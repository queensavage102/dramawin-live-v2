import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clapperboard,
  Clock,
  Coins,
  Gamepad2,
  Grid2x2,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  BOOST_ARCADE_COOLDOWN_MS,
  BOOST_DAILY_GAME_COIN_CAP,
} from '../utils/localState';

export type ArcadeGameId = 'emoji-flip' | 'neon-sequence';

interface MemoryArcadeSectionProps {
  dailyGameCoins: number;
  arcadeLastWinAt: number;
  onClaimArcadeWin: (
    game: ArcadeGameId,
    baseCoins: number
  ) => Promise<{ awarded: number; reason?: 'cooldown' | 'cap' }>;
}

const EMOJI_PAIRS = [
  { id: 'clapper', emoji: '🎬', label: 'Cinema' },
  { id: 'crown', emoji: '👑', label: 'Crown' },
  { id: 'popcorn', emoji: '🍿', label: 'Popcorn' },
  { id: 'masks', emoji: '🎭', label: 'Drama' },
  { id: 'fire', emoji: '🔥', label: 'Hot' },
  { id: 'gem', emoji: '💎', label: 'Gem' },
] as const;

type EmojiPairId = (typeof EMOJI_PAIRS)[number]['id'];

interface EmojiCardItem {
  uid: string;
  pairId: EmojiPairId;
  emoji: string;
  label: string;
}

function shuffleItems<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildEmojiFlipDeck(): EmojiCardItem[] {
  const deck: EmojiCardItem[] = [];
  EMOJI_PAIRS.forEach((pair) => {
    deck.push({
      uid: `${pair.id}-a-${Math.random().toString(36).slice(2, 7)}`,
      pairId: pair.id,
      emoji: pair.emoji,
      label: pair.label,
    });
    deck.push({
      uid: `${pair.id}-b-${Math.random().toString(36).slice(2, 7)}`,
      pairId: pair.id,
      emoji: pair.emoji,
      label: pair.label,
    });
  });
  return shuffleItems(deck);
}

/* ============================================================================
 * Game 1: Drama Emoji Flip (4x3 Card Match — 30s timer — +300 Coins)
 * ========================================================================== */

interface DramaEmojiFlipGameProps {
  canEarnCoins: boolean;
  cooldownSecondsLeft: number;
  dailyCapReached: boolean;
  onWin: (baseCoins: number) => Promise<{ awarded: number; reason?: 'cooldown' | 'cap' }>;
}

const DramaEmojiFlipGame: React.FC<DramaEmojiFlipGameProps> = ({
  canEarnCoins,
  cooldownSecondsLeft,
  dailyCapReached,
  onWin,
}) => {
  const [deck, setDeck] = useState<EmojiCardItem[]>(() => buildEmojiFlipDeck());
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [matchedPairs, setMatchedPairs] = useState<EmojiPairId[]>([]);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [timerStarted, setTimerStarted] = useState(false);
  const [boardLocked, setBoardLocked] = useState(false);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');
  const [awardState, setAwardState] = useState<{
    claiming: boolean;
    awarded: number | null;
    reason?: 'cooldown' | 'cap';
  }>({ claiming: false, awarded: null });

  const mismatchTimerRef = useRef<number | null>(null);
  const winClaimedRef = useRef(false);
  const onWinRef = useRef(onWin);

  useEffect(() => {
    onWinRef.current = onWin;
  }, [onWin]);

  useEffect(() => {
    return () => {
      if (mismatchTimerRef.current !== null) {
        window.clearTimeout(mismatchTimerRef.current);
      }
    };
  }, []);

  const resetRound = useCallback(() => {
    if (mismatchTimerRef.current !== null) {
      window.clearTimeout(mismatchTimerRef.current);
      mismatchTimerRef.current = null;
    }
    winClaimedRef.current = false;
    setDeck(buildEmojiFlipDeck());
    setFlippedIndices([]);
    setMatchedPairs([]);
    setSecondsLeft(30);
    setTimerStarted(false);
    setBoardLocked(false);
    setStatus('playing');
    setAwardState({ claiming: false, awarded: null });
  }, []);

  useEffect(() => {
    if (!timerStarted || status !== 'playing') return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          setStatus('lost');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timerStarted, status]);

  useEffect(() => {
    if (status !== 'won' || winClaimedRef.current) return;
    winClaimedRef.current = true;
    setAwardState({ claiming: true, awarded: null });
    void onWinRef
      .current(300)
      .then((res) => {
        setAwardState({ claiming: false, awarded: res.awarded, reason: res.reason });
      })
      .catch(() => {
        setAwardState({ claiming: false, awarded: 0 });
      });
  }, [status]);

  const handleCardTap = (index: number) => {
    if (status !== 'playing' || boardLocked) return;
    const card = deck[index];
    if (!card) return;
    if (flippedIndices.includes(index) || matchedPairs.includes(card.pairId)) return;

    if (!timerStarted) {
      setTimerStarted(true);
    }

    const nextFlipped = [...flippedIndices, index];
    setFlippedIndices(nextFlipped);

    if (nextFlipped.length < 2) return;

    const first = deck[nextFlipped[0]];
    const second = deck[nextFlipped[1]];
    if (!first || !second) return;

    if (first.pairId === second.pairId) {
      const nextMatched = [...matchedPairs, first.pairId];
      setMatchedPairs(nextMatched);
      setFlippedIndices([]);
      if (nextMatched.length >= EMOJI_PAIRS.length) {
        setStatus('won');
      }
      return;
    }

    setBoardLocked(true);
    mismatchTimerRef.current = window.setTimeout(() => {
      setFlippedIndices([]);
      setBoardLocked(false);
      mismatchTimerRef.current = null;
    }, 520);
  };

  return (
    <div className="space-y-3">
      {/* Status & 30s Timer Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
        <div className="flex items-center gap-2 text-indigo-200">
          <span className="font-semibold">
            Pairs: {matchedPairs.length} / {EMOJI_PAIRS.length}
          </span>
          <span aria-hidden="true" className="text-indigo-500/60">
            ·
          </span>
          <span className={canEarnCoins ? 'text-violet-300 font-semibold' : 'text-slate-400'}>
            {canEarnCoins
              ? '+300 Coins'
              : dailyCapReached
                ? 'Daily Cap Reached'
                : `Cooldown ${cooldownSecondsLeft}s`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={resetRound}
            aria-label="Shuffle and reset Emoji Flip board"
            className="min-h-[36px] px-2.5 rounded-lg bg-[#07080F] border border-indigo-500/30 text-slate-300 hover:text-white hover:border-indigo-400/60 inline-flex items-center gap-1.5 text-[11px] font-medium transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <div
            className={`min-h-[36px] px-2.5 rounded-lg border inline-flex items-center gap-1.5 font-bold ${
              secondsLeft <= 8 && status === 'playing'
                ? 'bg-rose-950/60 border-rose-500/60 text-rose-200'
                : 'bg-[#07080F] border-indigo-500/35 text-indigo-200'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{secondsLeft}s</span>
          </div>
        </div>
      </div>

      {/* 4x3 Card Match Grid */}
      <div className="grid grid-cols-4 gap-2 sm:gap-2.5">
        {deck.map((card, index) => {
          const isMatched = matchedPairs.includes(card.pairId);
          const isFaceUp = isMatched || flippedIndices.includes(index);

          return (
            <button
              key={card.uid}
              type="button"
              disabled={status !== 'playing' || isFaceUp}
              onClick={() => handleCardTap(index)}
              aria-label={isFaceUp ? `${card.label} matched or flipped` : `Flip card ${index + 1}`}
              className={`relative min-h-[64px] sm:min-h-[74px] rounded-xl flex items-center justify-center transition-all duration-150 select-none cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                isMatched
                  ? 'bg-emerald-500/20 border-2 border-emerald-400/75 shadow-[0_0_16px_rgba(16,185,129,0.28)] memory-card-matched-pop'
                  : isFaceUp
                    ? 'bg-gradient-to-br from-indigo-600/45 to-violet-600/45 border-2 border-indigo-400 shadow-[0_0_18px_rgba(99,102,241,0.38)] scale-[1.02]'
                    : 'bg-[#07080F] border border-indigo-500/30 hover:border-indigo-400/70 hover:bg-[#171A30] active:scale-[0.97]'
              }`}
            >
              {isFaceUp ? (
                <span className="text-2xl sm:text-3xl leading-none" role="img" aria-label={card.label}>
                  {card.emoji}
                </span>
              ) : (
                <Clapperboard className="w-5 h-5 text-indigo-400/55" />
              )}
            </button>
          );
        })}
      </div>

      {/* End-of-Round / Status Bar */}
      {status === 'playing' ? (
        <p className="text-xs text-slate-400 flex items-center justify-between gap-2">
          <span>{timerStarted ? 'Match all 6 drama pairs before 30s expires.' : 'Tap any card to start the 30s timer.'}</span>
        </p>
      ) : (
        <div className="rounded-xl bg-[#07080F] border border-indigo-500/35 p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-center sm:text-left">
            {status === 'won' ? (
              <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/40 text-indigo-300 flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5" />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 flex items-center justify-center shrink-0">
                <XCircle className="w-5 h-5" />
              </div>
            )}

            <div>
              <div className="text-sm font-bold text-white">
                {status === 'won'
                  ? awardState.claiming
                    ? 'Board Cleared! Crediting coins...'
                    : awardState.awarded && awardState.awarded > 0
                      ? `Board Cleared! +${awardState.awarded} Coins`
                      : 'Board Cleared! (Practice Mode)'
                  : `Time’s Up — ${matchedPairs.length} / ${EMOJI_PAIRS.length} Pairs`}
              </div>
              <div className="text-xs text-slate-400">
                {status === 'won'
                  ? awardState.awarded && awardState.awarded > 0
                    ? 'Added to your coin wallet.'
                    : awardState.reason === 'cap'
                      ? 'Daily arcade coin cap reached for today.'
                      : '1-minute cooldown active — wait before next coin drop.'
                  : 'Tap Play Again to reshuffle a fresh 4×3 board.'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={resetRound}
            className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 active:scale-[0.98] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition cursor-pointer shadow-lg shadow-indigo-600/25"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Again</span>
          </button>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * Game 2: Neon Sequence (4-Tile Indigo/Cyan/Violet/Emerald Simon Grid — +250)
 * ========================================================================== */

const NEON_TILES = [
  {
    index: 0,
    label: 'Indigo',
    idleClass: 'bg-[#171936] border-indigo-500/45 text-indigo-300 hover:border-indigo-400/75',
    activeClass: 'bg-indigo-500 border-indigo-200 text-white shadow-[0_0_28px_rgba(99,102,241,0.85)] scale-[1.03]',
  },
  {
    index: 1,
    label: 'Cyan',
    idleClass: 'bg-[#0D2130] border-cyan-500/45 text-cyan-300 hover:border-cyan-400/75',
    activeClass: 'bg-cyan-400 border-cyan-100 text-slate-950 shadow-[0_0_28px_rgba(34,211,238,0.85)] scale-[1.03]',
  },
  {
    index: 2,
    label: 'Violet',
    idleClass: 'bg-[#21153A] border-violet-500/45 text-violet-300 hover:border-violet-400/75',
    activeClass: 'bg-violet-500 border-violet-200 text-white shadow-[0_0_28px_rgba(139,92,246,0.85)] scale-[1.03]',
  },
  {
    index: 3,
    label: 'Emerald',
    idleClass: 'bg-[#0C2620] border-emerald-500/45 text-emerald-300 hover:border-emerald-400/75',
    activeClass: 'bg-emerald-400 border-emerald-100 text-slate-950 shadow-[0_0_28px_rgba(52,211,153,0.85)] scale-[1.03]',
  },
] as const;

const SEQUENCE_LENGTH = 4;

interface NeonSequenceGameProps {
  canEarnCoins: boolean;
  cooldownSecondsLeft: number;
  dailyCapReached: boolean;
  onWin: (baseCoins: number) => Promise<{ awarded: number; reason?: 'cooldown' | 'cap' }>;
}

const NeonSequenceGame: React.FC<NeonSequenceGameProps> = ({
  canEarnCoins,
  cooldownSecondsLeft,
  dailyCapReached,
  onWin,
}) => {
  const [phase, setPhase] = useState<'idle' | 'showing' | 'input' | 'won' | 'lost'>('idle');
  const [sequence, setSequence] = useState<number[]>([]);
  const [litTile, setLitTile] = useState<number | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [showingStep, setShowingStep] = useState(0);
  const [awardState, setAwardState] = useState<{
    claiming: boolean;
    awarded: number | null;
    reason?: 'cooldown' | 'cap';
  }>({ claiming: false, awarded: null });

  const timersRef = useRef<number[]>([]);
  const winClaimedRef = useRef(false);
  const onWinRef = useRef(onWin);

  useEffect(() => {
    onWinRef.current = onWin;
  }, [onWin]);

  const clearScheduledTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearScheduledTimers();
    };
  }, [clearScheduledTimers]);

  const startSequenceRound = useCallback(() => {
    clearScheduledTimers();
    winClaimedRef.current = false;
    const nextSeq = Array.from({ length: SEQUENCE_LENGTH }, () => Math.floor(Math.random() * 4));
    setSequence(nextSeq);
    setStepIndex(0);
    setShowingStep(0);
    setLitTile(null);
    setAwardState({ claiming: false, awarded: null });
    setPhase('showing');

    const stepIntervalMs = 680;
    const flashDurationMs = 440;

    nextSeq.forEach((tileIdx, i) => {
      const startAt = 320 + i * stepIntervalMs;
      const tOn = window.setTimeout(() => {
        setShowingStep(i + 1);
        setLitTile(tileIdx);
      }, startAt);
      const tOff = window.setTimeout(() => {
        setLitTile(null);
      }, startAt + flashDurationMs);
      timersRef.current.push(tOn, tOff);
    });

    const tDone = window.setTimeout(() => {
      setLitTile(null);
      setShowingStep(0);
      setPhase('input');
    }, 320 + nextSeq.length * stepIntervalMs + 120);
    timersRef.current.push(tDone);
  }, [clearScheduledTimers]);

  useEffect(() => {
    if (phase !== 'won' || winClaimedRef.current) return;
    winClaimedRef.current = true;
    setAwardState({ claiming: true, awarded: null });
    void onWinRef
      .current(250)
      .then((res) => {
        setAwardState({ claiming: false, awarded: res.awarded, reason: res.reason });
      })
      .catch(() => {
        setAwardState({ claiming: false, awarded: 0 });
      });
  }, [phase]);

  const handleTilePress = (tileIdx: number) => {
    if (phase !== 'input') return;

    setLitTile(tileIdx);
    const tFlash = window.setTimeout(() => {
      setLitTile((curr) => (curr === tileIdx ? null : curr));
    }, 200);
    timersRef.current.push(tFlash);

    const expectedTile = sequence[stepIndex];
    if (tileIdx !== expectedTile) {
      setPhase('lost');
      return;
    }

    const nextStep = stepIndex + 1;
    if (nextStep >= sequence.length) {
      setStepIndex(nextStep);
      setPhase('won');
      return;
    }

    setStepIndex(nextStep);
  };

  return (
    <div className="space-y-3.5">
      {/* Status & Step Progress */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
        <div className="flex items-center gap-2 text-indigo-200">
          <span className="font-semibold">
            {phase === 'showing'
              ? `Watch: ${showingStep} / ${SEQUENCE_LENGTH}`
              : phase === 'input' || phase === 'won'
                ? `Progress: ${stepIndex} / ${SEQUENCE_LENGTH}`
                : `4-Step Pattern`}
          </span>
          <span aria-hidden="true" className="text-indigo-500/60">
            ·
          </span>
          <span className={canEarnCoins ? 'text-violet-300 font-semibold' : 'text-slate-400'}>
            {canEarnCoins
              ? '+250 Coins'
              : dailyCapReached
                ? 'Daily Cap Reached'
                : `Cooldown ${cooldownSecondsLeft}s`}
          </span>
        </div>

        <button
          type="button"
          onClick={startSequenceRound}
          className="min-h-[36px] px-3 rounded-lg bg-[#07080F] border border-indigo-500/35 text-indigo-200 hover:text-white hover:border-indigo-400/70 inline-flex items-center gap-1.5 text-[11px] font-semibold transition-colors cursor-pointer"
        >
          {phase === 'idle' ? <Play className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
          <span>{phase === 'idle' ? 'Start' : 'New Pattern'}</span>
        </button>
      </div>

      {/* 4-Tile Indigo / Cyan / Violet / Emerald Grid */}
      <div className="grid grid-cols-2 gap-3 max-w-[320px] mx-auto">
        {NEON_TILES.map((tile) => {
          const isLit = litTile === tile.index;
          return (
            <button
              key={tile.label}
              type="button"
              disabled={phase !== 'input'}
              onClick={() => handleTilePress(tile.index)}
              aria-label={`${tile.label} tile`}
              className={`min-h-[82px] sm:min-h-[90px] rounded-2xl border-2 font-semibold text-xs sm:text-sm tracking-wide flex flex-col items-center justify-center gap-1 transition-all duration-150 cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                isLit ? tile.activeClass : tile.idleClass
              }`}
            >
              <span>{tile.label}</span>
            </button>
          );
        })}
      </div>

      {/* Action / Outcome Prompt */}
      {phase === 'idle' && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl bg-[#07080F] border border-indigo-500/25 p-3.5">
          <p className="text-xs text-slate-300 text-center sm:text-left">
            Watch the 4-tile glow sequence and repeat all 4 steps in order.
          </p>
          <button
            type="button"
            onClick={startSequenceRound}
            className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 active:scale-[0.98] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-lg shadow-indigo-600/25"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Start Sequence</span>
          </button>
        </div>
      )}

      {(phase === 'showing' || phase === 'input') && (
        <div className="rounded-xl bg-[#07080F] border border-indigo-500/25 px-3.5 py-2.5 text-xs text-center font-medium text-indigo-200">
          {phase === 'showing'
            ? 'Watch carefully — memorizing 4-step neon pattern...'
            : `Your turn — tap tile ${stepIndex + 1} of ${SEQUENCE_LENGTH}`}
        </div>
      )}

      {(phase === 'won' || phase === 'lost') && (
        <div className="rounded-xl bg-[#07080F] border border-indigo-500/35 p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-center sm:text-left">
            {phase === 'won' ? (
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 flex items-center justify-center shrink-0">
                <XCircle className="w-5 h-5" />
              </div>
            )}

            <div>
              <div className="text-sm font-bold text-white">
                {phase === 'won'
                  ? awardState.claiming
                    ? 'Sequence Matched! Crediting coins...'
                    : awardState.awarded && awardState.awarded > 0
                      ? `Sequence Matched! +${awardState.awarded} Coins`
                      : 'Sequence Matched! (Practice Mode)'
                  : 'Wrong Tile — Pattern Broken'}
              </div>
              <div className="text-xs text-slate-400">
                {phase === 'won'
                  ? awardState.awarded && awardState.awarded > 0
                    ? 'Added to your coin wallet.'
                    : awardState.reason === 'cap'
                      ? 'Daily arcade coin cap reached for today.'
                      : '1-minute cooldown active — wait before next coin drop.'
                  : 'Tap Try Again to watch a new 4-step sequence.'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={startSequenceRound}
            className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 active:scale-[0.98] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition cursor-pointer shadow-lg shadow-indigo-600/25"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{phase === 'won' ? 'Play Again' : 'Try Again'}</span>
          </button>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * Main Memory Arcade Section Container
 * ========================================================================== */

export const MemoryArcadeSection: React.FC<MemoryArcadeSectionProps> = ({
  dailyGameCoins,
  arcadeLastWinAt,
  onClaimArcadeWin,
}) => {
  const [activeGame, setActiveGame] = useState<ArcadeGameId>('emoji-flip');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const remaining = arcadeLastWinAt + BOOST_ARCADE_COOLDOWN_MS - Date.now();
    if (remaining <= 0) return;

    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= arcadeLastWinAt + BOOST_ARCADE_COOLDOWN_MS) {
        window.clearInterval(timer);
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [arcadeLastWinAt]);

  const cooldownSecondsLeft = useMemo(() => {
    if (!arcadeLastWinAt) return 0;
    const diff = arcadeLastWinAt + BOOST_ARCADE_COOLDOWN_MS - nowMs;
    return diff > 0 ? Math.ceil(diff / 1000) : 0;
  }, [arcadeLastWinAt, nowMs]);

  const dailyCapReached = dailyGameCoins >= BOOST_DAILY_GAME_COIN_CAP;
  const canEarnCoins = cooldownSecondsLeft === 0 && !dailyCapReached;

  return (
    <section
      aria-labelledby="memory-arcade-heading"
      className="rounded-2xl bg-[#111322]/95 backdrop-blur-md border border-indigo-500/30 p-4 sm:p-5 space-y-4 shadow-xl shadow-black/40"
    >
      {/* Header + Segmented Game Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/35 text-indigo-300 flex items-center justify-center shrink-0">
            <Gamepad2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2
              id="memory-arcade-heading"
              className="text-base sm:text-lg font-display font-bold text-white leading-tight"
            >
              Memory Arcade
            </h2>
            <div className="text-xs text-slate-400 font-mono-num mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                Today: {dailyGameCoins.toLocaleString()} / {BOOST_DAILY_GAME_COIN_CAP.toLocaleString()} Coins
              </span>
              <span aria-hidden="true">·</span>
              <span className={canEarnCoins ? 'text-emerald-300' : 'text-indigo-300'}>
                {dailyCapReached
                  ? 'Daily limit reached'
                  : cooldownSecondsLeft > 0
                    ? `Next reward in ${cooldownSecondsLeft}s`
                    : '1m cooldown ready'}
              </span>
            </div>
          </div>
        </div>

        {/* Segmented Control */}
        <div
          role="tablist"
          aria-label="Choose Memory Arcade mini-game"
          className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-[#07080F] border border-indigo-500/25 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeGame === 'emoji-flip'}
            onClick={() => setActiveGame('emoji-flip')}
            className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
              activeGame === 'emoji-flip'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-600/25'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Emoji Flip</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeGame === 'neon-sequence'}
            onClick={() => setActiveGame('neon-sequence')}
            className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
              activeGame === 'neon-sequence'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-600/25'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Grid2x2 className="w-3.5 h-3.5 shrink-0" />
            <span>Neon Sequence</span>
          </button>
        </div>
      </div>

      {/* Active Mini-Game Surface */}
      {activeGame === 'emoji-flip' ? (
        <DramaEmojiFlipGame
          canEarnCoins={canEarnCoins}
          cooldownSecondsLeft={cooldownSecondsLeft}
          dailyCapReached={dailyCapReached}
          onWin={(baseCoins) => onClaimArcadeWin('emoji-flip', baseCoins)}
        />
      ) : (
        <NeonSequenceGame
          canEarnCoins={canEarnCoins}
          cooldownSecondsLeft={cooldownSecondsLeft}
          dailyCapReached={dailyCapReached}
          onWin={(baseCoins) => onClaimArcadeWin('neon-sequence', baseCoins)}
        />
      )}

      <div className="pt-1 border-t border-indigo-500/20 flex items-center justify-between text-[11px] text-slate-400 font-mono-num">
        <span className="inline-flex items-center gap-1.5">
          <Coins className="w-3.5 h-3.5 text-indigo-400" />
          <span>Emoji Flip +300 · Neon Sequence +250</span>
        </span>
        <span>1m cooldown</span>
      </div>
    </section>
  );
};
