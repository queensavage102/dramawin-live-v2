import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Loader2, ShieldCheck, Sparkles, Users, X } from 'lucide-react';
import { MONETAG_LINK } from '../constants';
import { useSponsorVisibilityTimers } from '../utils/useSponsorVisibilityTimer';

const ENTRY_AD_DURATION_MS = 10_000;

interface WatchPartyEntryAdModalProps {
  open: boolean;
  roomCode?: string;
  roomTitle?: string;
  mode?: 'create' | 'join' | 'rejoin';
  onComplete: () => Promise<void> | void;
  onCancel: () => void;
}

export const WatchPartyEntryAdModal: React.FC<WatchPartyEntryAdModalProps> = ({
  open,
  roomCode,
  roomTitle,
  mode = 'join',
  onComplete,
  onCancel,
}) => {
  const [entering, setEntering] = useState(false);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const handleTimerComplete = useCallback(async () => {
    setEntering(true);
    try {
      await onCompleteRef.current();
    } finally {
      setEntering(false);
    }
  }, []);

  const { timers, startTimer, cancelTimer, resetAllTimers } =
    useSponsorVisibilityTimers<'entryAd'>(handleTimerComplete);

  useEffect(() => {
    if (!open) {
      setEntering(false);
      resetAllTimers();
    }
  }, [open, resetAllTimers]);

  if (!open) return null;

  const timer = timers.entryAd;
  const actionLabel =
    mode === 'create'
      ? 'Create & Enter Watch Party'
      : mode === 'rejoin'
        ? 'Re-join Watch Party'
        : 'Join Watch Party';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Watch Party Entry Sponsor Pass"
      className="fixed inset-0 z-[2147483600] bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="relative w-full max-w-md rounded-3xl bg-gradient-to-b from-[#1B150A] via-[#100D08] to-[#08080A] border border-[#D4AF37]/55 shadow-[0_0_75px_rgba(212,175,55,0.28)] p-6 sm:p-7 text-center space-y-5 overflow-hidden">
        {!entering && !timer?.isCompleting && (
          <button
            type="button"
            onClick={() => {
              cancelTimer('entryAd');
              onCancel();
            }}
            aria-label="Cancel Watch Party entry"
            className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-white/[0.07] hover:bg-white/[0.15] border border-white/15 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="mx-auto w-14 h-14 rounded-2xl gold-gradient-bg text-[#181307] flex items-center justify-center shadow-[0_0_24px_rgba(212,175,55,0.45)]">
          <Users className="w-7 h-7" />
        </div>

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/45 text-[10px] font-black uppercase tracking-widest text-[#FCE7A2]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#FBBF24]" />
            <span>1-Ad Room Entry Pass · 10s</span>
          </div>

          <h2 className="text-xl sm:text-2xl font-display font-extrabold text-white leading-tight">
            {actionLabel}
          </h2>

          {(roomCode || roomTitle) && (
            <p className="text-xs text-zinc-300 line-clamp-2">
              {roomCode ? (
                <span className="font-mono-num font-bold text-[#FCE7A2] mr-1.5">
                  {roomCode}
                </span>
              ) : null}
              {roomTitle ? <span>· {roomTitle}</span> : null}
            </p>
          )}

          <p className="text-xs text-zinc-400 leading-relaxed pt-1">
            Watch 1 quick 10-second sponsor ad to unlock the synchronized Watch Party lobby with zero mid-video interruptions.
          </p>
        </div>

        {timer || entering ? (
          <div className="space-y-3">
            <div className="relative w-full overflow-hidden min-h-[52px] px-4 rounded-2xl bg-[#151109] border border-[#D4AF37]/80 text-[#FFF8E7] text-sm font-extrabold font-mono-num flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(251,191,36,0.3)]">
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 gold-gradient-bg opacity-85 transition-[width] duration-150 ease-linear"
                style={{ width: `${entering || timer?.isCompleting ? 100 : timer?.progressPct || 0}%` }}
              />
              <span className="relative z-10 inline-flex items-center gap-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                <Loader2 className="w-4 h-4 animate-spin text-[#FFF3B0]" />
                <span>
                  {entering || timer?.isCompleting
                    ? 'Entering Watch Party...'
                    : `Unlocking Room in ${timer?.secondsLeft ?? 10}s...`}
                </span>
              </span>
            </div>

            {!entering && !timer?.isCompleting && (
              <button
                type="button"
                onClick={() => {
                  cancelTimer('entryAd');
                  onCancel();
                }}
                className="text-xs font-semibold text-zinc-400 hover:text-zinc-200 underline underline-offset-4 cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            <a
              href={MONETAG_LINK}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => startTimer('entryAd', ENTRY_AD_DURATION_MS)}
              className="w-full min-h-[52px] px-5 rounded-2xl gold-gradient-bg text-[#181307] text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_10px_28px_rgba(212,175,55,0.45)] hover:brightness-105 active:scale-[0.98] cursor-pointer transition"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Watch 10s Sponsor Ad to Enter</span>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </a>

            <button
              type="button"
              onClick={onCancel}
              className="inline-block text-xs font-semibold text-zinc-400 hover:text-zinc-200 underline underline-offset-4 cursor-pointer pt-1"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
