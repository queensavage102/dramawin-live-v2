import { useCallback, useEffect, useRef, useState } from 'react';

export const AD_CLOSED_EARLY_MESSAGE = 'Ad closed early — watch full 10s ad to unlock';

export interface SponsorTimerSnapshot {
  remainingMs: number;
  secondsLeft: number;
  progressPct: number;
  isCompleting: boolean;
}

interface InternalTimerEntry {
  runId: number;
  durationMs: number;
  clickedAt: number;
  awayStartedAt: number | null;
  everLeftApp: boolean;
  isCompleting: boolean;
}

function isUserAwayFromApp(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.visibilityState === 'hidden') return true;
  if (typeof document.hasFocus === 'function' && !document.hasFocus()) return true;
  return false;
}

/**
 * Tracks sponsor verification countdowns strictly using actual away-on-ad-tab
 * elapsed timestamps (`visibilitychange` / `blur` / `focus` + `Date.now()`).
 * Switching back to the app before the full duration elapses immediately
 * cancels and resets the timer with an early-exit error message.
 */
export function useSponsorVisibilityTimers<K extends string>(
  onComplete: (key: K) => void | Promise<void>
) {
  const entriesRef = useRef<Partial<Record<K, InternalTimerEntry>>>({});
  const activeRunIdRef = useRef<Partial<Record<K, number>>>({});
  const nextRunIdRef = useRef(1);
  const onCompleteRef = useRef(onComplete);
  const [snapshots, setSnapshots] = useState<Partial<Record<K, SponsorTimerSnapshot>>>({});
  const [earlyErrors, setEarlyErrors] = useState<Partial<Record<K, string>>>({});

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const syncSnapshots = useCallback((now: number) => {
    const next: Partial<Record<K, SponsorTimerSnapshot>> = {};
    const keys = Object.keys(entriesRef.current) as K[];
    const awayNow = isUserAwayFromApp();
    let terminatedEarlyKeys: K[] | null = null;

    for (const key of keys) {
      const entry = entriesRef.current[key];
      if (!entry || activeRunIdRef.current[key] !== entry.runId) {
        continue;
      }

      if (entry.isCompleting) {
        next[key] = {
          remainingMs: 0,
          secondsLeft: 0,
          progressPct: 100,
          isCompleting: true,
        };
        continue;
      }

      if (awayNow) {
        if (entry.awayStartedAt === null) {
          entry.awayStartedAt = now;
        }
        entry.everLeftApp = true;

        const awayElapsedMs = Math.max(0, now - entry.awayStartedAt);
        const remainingMs = Math.max(0, entry.durationMs - awayElapsedMs);
        const progressPct =
          entry.durationMs > 0
            ? Math.min(100, Math.max(0, (awayElapsedMs / entry.durationMs) * 100))
            : 100;

        if (remainingMs <= 0) {
          const completedRunId = entry.runId;
          entry.isCompleting = true;
          next[key] = {
            remainingMs: 0,
            secondsLeft: 0,
            progressPct: 100,
            isCompleting: true,
          };

          void Promise.resolve(onCompleteRef.current(key)).finally(() => {
            if (entriesRef.current[key]?.runId === completedRunId) {
              delete entriesRef.current[key];
            }
            if (activeRunIdRef.current[key] === completedRunId) {
              delete activeRunIdRef.current[key];
            }
            setSnapshots((prev) => {
              if (!prev[key]) return prev;
              const copy = { ...prev };
              delete copy[key];
              return copy;
            });
          });
          continue;
        }

        next[key] = {
          remainingMs,
          secondsLeft: Math.max(1, Math.ceil(remainingMs / 1000)),
          progressPct,
          isCompleting: false,
        };
        continue;
      }

      // User is currently visible/focused in the app.
      // Allow a brief grace window right after tapping the ad link so the external tab can open.
      const sinceClickMs = now - entry.clickedAt;
      const inLaunchGrace = !entry.everLeftApp && sinceClickMs < 1200;

      if (inLaunchGrace || (entry.everLeftApp && sinceClickMs < 450)) {
        next[key] = {
          remainingMs: entry.durationMs,
          secondsLeft: Math.max(1, Math.ceil(entry.durationMs / 1000)),
          progressPct: 0,
          isCompleting: false,
        };
        continue;
      }

      const awayElapsedMs =
        entry.awayStartedAt !== null ? Math.max(0, now - entry.awayStartedAt) : 0;

      if (awayElapsedMs >= entry.durationMs) {
        const completedRunId = entry.runId;
        entry.isCompleting = true;
        next[key] = {
          remainingMs: 0,
          secondsLeft: 0,
          progressPct: 100,
          isCompleting: true,
        };

        void Promise.resolve(onCompleteRef.current(key)).finally(() => {
          if (entriesRef.current[key]?.runId === completedRunId) {
            delete entriesRef.current[key];
          }
          if (activeRunIdRef.current[key] === completedRunId) {
            delete activeRunIdRef.current[key];
          }
          setSnapshots((prev) => {
            if (!prev[key]) return prev;
            const copy = { ...prev };
            delete copy[key];
            return copy;
          });
        });
        continue;
      }

      // Returned before the full duration elapsed on the sponsor tab -> reset immediately.
      delete activeRunIdRef.current[key];
      delete entriesRef.current[key];
      if (!terminatedEarlyKeys) terminatedEarlyKeys = [];
      terminatedEarlyKeys.push(key);
    }

    setSnapshots(next);

    if (terminatedEarlyKeys && terminatedEarlyKeys.length > 0) {
      setEarlyErrors((prev) => {
        const updated = { ...prev };
        for (const k of terminatedEarlyKeys!) {
          updated[k] = AD_CLOSED_EARLY_MESSAGE;
        }
        return updated;
      });
    }
  }, []);

  const hasAnyActive = Object.keys(snapshots).length > 0;

  useEffect(() => {
    if (!hasAnyActive) return;

    const handleVisibilityChange = () => {
      const now = Date.now();
      if (document.visibilityState === 'hidden') {
        const keys = Object.keys(entriesRef.current) as K[];
        for (const key of keys) {
          const entry = entriesRef.current[key];
          if (!entry || entry.isCompleting) continue;
          if (entry.awayStartedAt === null) {
            entry.awayStartedAt = now;
          }
          entry.everLeftApp = true;
        }
      }
      syncSnapshots(now);
    };

    const handleWindowBlur = () => {
      const now = Date.now();
      const keys = Object.keys(entriesRef.current) as K[];
      for (const key of keys) {
        const entry = entriesRef.current[key];
        if (!entry || entry.isCompleting) continue;
        if (entry.awayStartedAt === null) {
          entry.awayStartedAt = now;
        }
        entry.everLeftApp = true;
      }
    };

    const handleWindowFocus = () => {
      syncSnapshots(Date.now());
    };

    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const intervalId = window.setInterval(() => {
      syncSnapshots(Date.now());
    }, 150);

    return () => {
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(intervalId);
    };
  }, [hasAnyActive, syncSnapshots]);

  const startTimer = useCallback(
    (key: K, durationMs: number) => {
      const existing = entriesRef.current[key];
      if (existing) return;

      const now = Date.now();
      const awayNow = isUserAwayFromApp();
      const runId = nextRunIdRef.current++;
      activeRunIdRef.current[key] = runId;

      entriesRef.current[key] = {
        runId,
        durationMs,
        clickedAt: now,
        awayStartedAt: awayNow ? now : null,
        everLeftApp: awayNow,
        isCompleting: false,
      };

      setEarlyErrors((prev) => {
        if (!prev[key]) return prev;
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });

      syncSnapshots(now);
    },
    [syncSnapshots]
  );

  const cancelTimer = useCallback((key: K) => {
    const existing = entriesRef.current[key];
    if (!existing || existing.isCompleting) return;

    delete activeRunIdRef.current[key];
    delete entriesRef.current[key];

    setSnapshots((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  }, []);

  const clearEarlyError = useCallback((key: K) => {
    setEarlyErrors((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  }, []);

  const resetAllTimers = useCallback(() => {
    entriesRef.current = {};
    activeRunIdRef.current = {};
    setSnapshots({});
    setEarlyErrors({});
  }, []);

  return {
    timers: snapshots,
    earlyErrors,
    clearEarlyError,
    startTimer,
    cancelTimer,
    resetAllTimers,
  };
}
