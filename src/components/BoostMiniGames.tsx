import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clapperboard,
  Clock,
  Coins,
  ExternalLink,
  Gamepad2,
  Grid2x2,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  XCircle,
} from 'lucide-react';
import { resolveSponsorLink } from '../constants';
import {
  BOOST_ARCADE_COOLDOWN_MS,
  BOOST_DAILY_GAME_COIN_CAP,
  loadLocalAppConfig,
} from '../utils/localState';

export type ArcadeGameId = 'emoji-flip' | 'neon-sequence' | 'sky-dash';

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
    <div className="flex-1 min-h-0 flex flex-col px-3 sm:px-5 py-3 gap-3 overflow-y-auto">
      {/* Status & 30s Timer Row */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
        <div className="flex items-center gap-1.5 text-[#FDA4AF]">
          <span className="font-semibold">
            {matchedPairs.length}/{EMOJI_PAIRS.length} Pairs
          </span>
          <span aria-hidden="true" className="text-[#5C1D2E]">
            ·
          </span>
          <span className={canEarnCoins ? 'text-rose-300 font-semibold' : 'text-zinc-400'}>
            {canEarnCoins
              ? '+300 Coins'
              : dailyCapReached
                ? 'Cap Reached'
                : `Cooldown ${cooldownSecondsLeft}s`}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={resetRound}
            aria-label="Shuffle and reset Emoji Flip board"
            className="h-8 px-2.5 rounded-lg bg-[#1A080E] border border-[#5C1D2E]/50 text-zinc-300 hover:text-white hover:border-[#E11D48]/60 inline-flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>

          <div
            className={`h-8 px-2.5 rounded-lg border inline-flex items-center gap-1 font-bold text-[11px] ${
              secondsLeft <= 8 && status === 'playing'
                ? 'bg-rose-950/60 border-rose-500/60 text-rose-200'
                : 'bg-[#1A080E] border-[#5C1D2E]/50 text-[#FDA4AF]'
            }`}
          >
            <Clock className="w-3 h-3" />
            <span>{secondsLeft}s</span>
          </div>
        </div>
      </div>

      {/* 4x3 Card Match Grid expanded to fill available height */}
      <div className="flex-1 min-h-[260px] w-full max-w-2xl mx-auto grid grid-cols-4 grid-rows-3 gap-2 sm:gap-3">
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
              className={`relative h-full min-h-[72px] rounded-2xl flex items-center justify-center transition-all duration-150 select-none cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D48] ${
                isMatched
                  ? 'bg-emerald-500/20 border-2 border-emerald-400/75 shadow-[0_0_14px_rgba(16,185,129,0.28)] memory-card-matched-pop'
                  : isFaceUp
                    ? 'bg-gradient-to-br from-[#E11D48]/45 to-[#FF6B00]/40 border-2 border-[#E11D48] shadow-[0_0_14px_rgba(225,29,72,0.35)] scale-[1.02]'
                    : 'bg-[#1A080E] border border-[#5C1D2E]/50 hover:border-[#E11D48]/70 hover:bg-[#2E0D17] active:scale-[0.97]'
              }`}
            >
              {isFaceUp ? (
                <span className="text-3xl sm:text-4xl leading-none" role="img" aria-label={card.label}>
                  {card.emoji}
                </span>
              ) : (
                <Clapperboard className="w-6 h-6 text-[#FDA4AF]/60" />
              )}
            </button>
          );
        })}
      </div>

      {/* End-of-Round / Status Bar */}
      {status === 'playing' ? (
        <p className="shrink-0 text-[11px] text-center text-slate-400">
          {timerStarted ? 'Match all 6 drama pairs before 30s expires.' : 'Tap any card to start the 30s timer.'}
        </p>
      ) : (
        <div className="shrink-0 rounded-xl bg-[#1A080E] border border-[#5C1D2E]/50 p-2.5 flex items-center justify-between gap-2.5 max-w-2xl w-full mx-auto">
          <div className="flex items-center gap-2 min-w-0">
            {status === 'won' ? (
              <div className="w-8 h-8 rounded-lg bg-[#E11D48]/20 border border-[#E11D48]/40 text-[#FDA4AF] flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4" />
              </div>
            ) : (
              <div className="w-8 h-8 rounded-lg bg-rose-500/15 border border-[#5C1D2E]/50 text-rose-300 flex items-center justify-center shrink-0">
                <XCircle className="w-4 h-4" />
              </div>
            )}

            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">
                {status === 'won'
                  ? awardState.claiming
                    ? 'Board Cleared! Crediting...'
                    : awardState.awarded && awardState.awarded > 0
                      ? `Board Cleared! +${awardState.awarded} Coins`
                      : 'Board Cleared! (Practice)'
                  : `Time’s Up (${matchedPairs.length}/${EMOJI_PAIRS.length})`}
              </div>
              <div className="text-[11px] text-zinc-400 truncate">
                {status === 'won'
                  ? awardState.awarded && awardState.awarded > 0
                    ? 'Added to your coin wallet.'
                    : awardState.reason === 'cap'
                      ? 'Daily arcade cap reached.'
                      : '1m cooldown active.'
                  : 'Tap Play Again to reshuffle.'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={resetRound}
            className="min-h-[36px] px-3 rounded-lg bg-[#E11D48] hover:brightness-110 active:scale-[0.98] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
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
    activeClass: 'bg-indigo-500 border-indigo-200 text-white shadow-[0_0_24px_rgba(99,102,241,0.85)] scale-[1.03]',
  },
  {
    index: 1,
    label: 'Cyan',
    idleClass: 'bg-[#0D2130] border-rose-500/45 text-rose-300 hover:border-rose-400/75',
    activeClass: 'bg-rose-400 border-rose-100 text-slate-950 shadow-[0_0_24px_rgba(253,164,175,0.85)] scale-[1.03]',
  },
  {
    index: 2,
    label: 'Violet',
    idleClass: 'bg-[#21153A] border-rose-500/45 text-rose-300 hover:border-rose-400/75',
    activeClass: 'bg-rose-500 border-rose-200 text-white shadow-[0_0_24px_rgba(225,29,72,0.85)] scale-[1.03]',
  },
  {
    index: 3,
    label: 'Emerald',
    idleClass: 'bg-[#0C2620] border-emerald-500/45 text-emerald-300 hover:border-emerald-400/75',
    activeClass: 'bg-emerald-400 border-emerald-100 text-slate-950 shadow-[0_0_24px_rgba(52,211,153,0.85)] scale-[1.03]',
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
    <div className="flex-1 min-h-0 flex flex-col px-3 sm:px-5 py-3 gap-3 overflow-y-auto">
      {/* Status & Step Progress */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
        <div className="flex items-center gap-1.5 text-[#FDA4AF]">
          <span className="font-semibold">
            {phase === 'showing'
              ? `Watch: ${showingStep}/${SEQUENCE_LENGTH}`
              : phase === 'input' || phase === 'won'
                ? `Step ${stepIndex}/${SEQUENCE_LENGTH}`
                : '4-Step Pattern'}
          </span>
          <span aria-hidden="true" className="text-[#5C1D2E]">
            ·
          </span>
          <span className={canEarnCoins ? 'text-rose-300 font-semibold' : 'text-zinc-400'}>
            {canEarnCoins
              ? '+250 Coins'
              : dailyCapReached
                ? 'Cap Reached'
                : `Cooldown ${cooldownSecondsLeft}s`}
          </span>
        </div>

        <button
          type="button"
          onClick={startSequenceRound}
          className="h-8 px-2.5 rounded-lg bg-[#1A080E] border border-[#5C1D2E]/50 text-[#FDA4AF] hover:text-white hover:border-[#E11D48]/70 inline-flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer"
        >
          {phase === 'idle' ? <Play className="w-3 h-3" /> : <RotateCcw className="w-3 h-3" />}
          <span>{phase === 'idle' ? 'Start' : 'New Pattern'}</span>
        </button>
      </div>

      {/* 4-Tile Indigo / Cyan / Violet / Emerald Grid expanded to fill available height */}
      <div className="flex-1 min-h-[260px] w-full max-w-xl mx-auto grid grid-cols-2 grid-rows-2 gap-3 sm:gap-4">
        {NEON_TILES.map((tile) => {
          const isLit = litTile === tile.index;
          return (
            <button
              key={tile.label}
              type="button"
              disabled={phase !== 'input'}
              onClick={() => handleTilePress(tile.index)}
              aria-label={`${tile.label} tile`}
              className={`h-full min-h-[110px] rounded-2xl border-2 font-bold text-sm sm:text-base tracking-wide flex items-center justify-center transition-all duration-150 cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D48] ${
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
        <div className="shrink-0 w-full max-w-xl mx-auto flex items-center justify-between gap-2 rounded-xl bg-[#1A080E] border border-[#5C1D2E]/50 p-2.5">
          <p className="text-[11px] text-zinc-300 leading-snug">
            Watch the 4-tile sequence and repeat it in order.
          </p>
          <button
            type="button"
            onClick={startSequenceRound}
            className="min-h-[36px] px-3.5 rounded-lg bg-[#E11D48] hover:brightness-110 active:scale-[0.98] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Start</span>
          </button>
        </div>
      )}

      {(phase === 'showing' || phase === 'input') && (
        <div className="shrink-0 w-full max-w-xl mx-auto rounded-xl bg-[#1A080E] border border-[#5C1D2E]/50 px-3 py-2 text-[11px] text-center font-medium text-[#FDA4AF]">
          {phase === 'showing'
            ? 'Watch carefully — memorizing 4-step pattern...'
            : `Your turn — tap tile ${stepIndex + 1} of ${SEQUENCE_LENGTH}`}
        </div>
      )}

      {(phase === 'won' || phase === 'lost') && (
        <div className="shrink-0 w-full max-w-xl mx-auto rounded-xl bg-[#1A080E] border border-[#5C1D2E]/50 p-2.5 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            {phase === 'won' ? (
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            ) : (
              <div className="w-8 h-8 rounded-lg bg-rose-500/15 border border-[#5C1D2E]/50 text-rose-300 flex items-center justify-center shrink-0">
                <XCircle className="w-4 h-4" />
              </div>
            )}

            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">
                {phase === 'won'
                  ? awardState.claiming
                    ? 'Sequence Matched! Crediting...'
                    : awardState.awarded && awardState.awarded > 0
                      ? `Matched! +${awardState.awarded} Coins`
                      : 'Matched! (Practice)'
                  : 'Wrong Tile — Broken'}
              </div>
              <div className="text-[11px] text-zinc-400 truncate">
                {phase === 'won'
                  ? awardState.awarded && awardState.awarded > 0
                    ? 'Added to your coin wallet.'
                    : awardState.reason === 'cap'
                      ? 'Daily arcade cap reached.'
                      : '1m cooldown active.'
                  : 'Tap Try Again for a new pattern.'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={startSequenceRound}
            className="min-h-[36px] px-3 rounded-lg bg-[#E11D48] hover:brightness-110 active:scale-[0.98] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{phase === 'won' ? 'Play Again' : 'Try Again'}</span>
          </button>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * Game 3: Sky Dash (60fps Flappy-Style Pillar Runner — 8 Gates — +350 Coins)
 * ========================================================================== */

const SKY_CANVAS_W = 480;
const SKY_CANVAS_H = 290;
const SKY_PLAYER_X = 128;
const SKY_PLAYER_R = 13;
const SKY_GRAVITY = 960;
const SKY_FLAP_VY = -310;
const SKY_MAX_VY = 460;
const SKY_PIPE_W = 44;
const SKY_PIPE_GAP = 120;
const SKY_PIPE_SPACING = 188;
const SKY_BASE_SPEED = 148;
const SKY_TARGET_GATES = 8;
const SKY_REWARD_COINS = 350;
const SKY_RETRY_AD_SECONDS = 10;
const SKY_RETRY_AD_MS = SKY_RETRY_AD_SECONDS * 1000;

interface SkyPipe {
  x: number;
  gapY: number;
  passed: boolean;
}

interface SkySpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface SkyDashGameProps {
  canEarnCoins: boolean;
  cooldownSecondsLeft: number;
  dailyCapReached: boolean;
  onWin: (baseCoins: number) => Promise<{ awarded: number; reason?: 'cooldown' | 'cap' }>;
}

const SkyDashGame: React.FC<SkyDashGameProps> = ({
  canEarnCoins,
  cooldownSecondsLeft,
  dailyCapReached,
  onWin,
}) => {
  const [phase, setPhase] = useState<'idle' | 'playing' | 'won' | 'lost'>('idle');
  const [gatesPassed, setGatesPassed] = useState(0);
  const [bestGates, setBestGates] = useState(0);
  const [awardState, setAwardState] = useState<{
    claiming: boolean;
    awarded: number | null;
    reason?: 'cooldown' | 'cap';
  }>({ claiming: false, awarded: null });

  // 10s timestamp-verified ad retry state on Game Over
  const [adRetryActive, setAdRetryActive] = useState(false);
  const [adSecondsLeft, setAdSecondsLeft] = useState(SKY_RETRY_AD_SECONDS);
  const [adRetryWarning, setAdRetryWarning] = useState<string | null>(null);
  const [adRetryUnlockedNotice, setAdRetryUnlockedNotice] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef<'idle' | 'playing' | 'won' | 'lost'>('idle');
  const onWinRef = useRef(onWin);
  const winClaimedRef = useRef(false);

  // Mutable 60fps simulation state (with responsive logical dimensions)
  const simRef = useRef<{
    worldW: number;
    worldH: number;
    playerX: number;
    viewScale: number;
    playerY: number;
    playerVy: number;
    pipes: SkyPipe[];
    sparks: SkySpark[];
    stars: Array<{ x: number; y: number; r: number; speed: number; alpha: number }>;
    gatesCleared: number;
    elapsed: number;
    flashAlpha: number;
    flapTimer: number;
  }>({
    worldW: SKY_CANVAS_W,
    worldH: SKY_CANVAS_H,
    playerX: SKY_PLAYER_X,
    viewScale: 1,
    playerY: SKY_CANVAS_H * 0.48,
    playerVy: 0,
    pipes: [],
    sparks: [],
    stars: Array.from({ length: 42 }, (_, i) => ({
      x: (i * 53) % SKY_CANVAS_W,
      y: 18 + ((i * 71) % (SKY_CANVAS_H - 40)),
      r: i % 4 === 0 ? 1.8 : 1.1,
      speed: 14 + (i % 5) * 6,
      alpha: 0.25 + (i % 4) * 0.16,
    })),
    gatesCleared: 0,
    elapsed: 0,
    flashAlpha: 0,
    flapTimer: 0,
  });

  // Ad retry timestamp verification refs
  const adClickedAtRef = useRef<number | null>(null);
  const awayStartedAtRef = useRef<number | null>(null);
  const accumulatedAwayMsRef = useRef(0);
  const adRetryActiveRef = useRef(false);

  useEffect(() => {
    onWinRef.current = onWin;
  }, [onWin]);

  const spawnNextPipe = useCallback((xPos: number): SkyPipe => {
    const worldH = simRef.current.worldH;
    const margin = Math.max(18, Math.min(34, worldH * 0.08));
    const minCenter = 10 + SKY_PIPE_GAP / 2 + margin;
    const maxCenter = Math.max(minCenter + 10, worldH - 14 - SKY_PIPE_GAP / 2 - margin);
    const gapY = minCenter + Math.random() * (maxCenter - minCenter);
    return { x: xPos, gapY, passed: false };
  }, []);

  const buildInitialPipes = useCallback(
    (worldW: number): SkyPipe[] => {
      const startX = worldW + 70;
      const count = Math.max(3, Math.ceil((worldW + SKY_PIPE_SPACING * 2) / SKY_PIPE_SPACING));
      return Array.from({ length: count }, (_, idx) =>
        spawnNextPipe(startX + idx * SKY_PIPE_SPACING)
      );
    },
    [spawnNextPipe]
  );

  const resetSimState = useCallback(
    (nextPhase: 'idle' | 'playing') => {
      phaseRef.current = nextPhase;
      winClaimedRef.current = false;
      const { worldW, worldH } = simRef.current;
      simRef.current = {
        ...simRef.current,
        playerY: worldH * 0.48,
        playerVy: nextPhase === 'playing' ? SKY_FLAP_VY : 0,
        pipes: buildInitialPipes(worldW),
        sparks: [],
        gatesCleared: 0,
        elapsed: 0,
        flashAlpha: 0,
      };
      setPhase(nextPhase);
      setGatesPassed(0);
      setAwardState({ claiming: false, awarded: null });
    },
    [buildInitialPipes]
  );

  // Initialize pipes on mount
  useEffect(() => {
    simRef.current.pipes = buildInitialPipes(simRef.current.worldW);
  }, [buildInitialPipes]);

  const resetAdRetryTracking = useCallback(() => {
    adRetryActiveRef.current = false;
    adClickedAtRef.current = null;
    awayStartedAtRef.current = null;
    accumulatedAwayMsRef.current = 0;
    setAdRetryActive(false);
    setAdSecondsLeft(SKY_RETRY_AD_SECONDS);
    setAdRetryWarning(null);
    if (typeof document !== 'undefined') {
      document.title = 'DramaWin';
    }
  }, []);

  const unlockNextRoundAfterAd = useCallback(() => {
    resetAdRetryTracking();
    setAdRetryUnlockedNotice(true);
    resetSimState('idle');
    window.setTimeout(() => {
      setAdRetryUnlockedNotice(false);
    }, 3200);
  }, [resetAdRetryTracking, resetSimState]);

  // Trigger win reward once on 8/8 gates
  useEffect(() => {
    if (phase !== 'won' || winClaimedRef.current) return;
    winClaimedRef.current = true;
    setAwardState({ claiming: true, awarded: null });
    void onWinRef
      .current(SKY_REWARD_COINS)
      .then((res) => {
        setAwardState({ claiming: false, awarded: res.awarded, reason: res.reason });
      })
      .catch(() => {
        setAwardState({ claiming: false, awarded: 0 });
      });
  }, [phase]);

  // Timestamp-verified 10s ad retry listener (Date.now() on visibilitychange & focus)
  useEffect(() => {
    if (phase !== 'lost' || !adRetryActive) return;

    const evaluateElapsed = (isReturning: boolean) => {
      if (!adRetryActiveRef.current) return;
      const now = Date.now();

      if (typeof document !== 'undefined' && document.hidden) {
        if (awayStartedAtRef.current === null) {
          awayStartedAtRef.current = now;
        }
        const totalAway =
          accumulatedAwayMsRef.current + Math.max(0, now - awayStartedAtRef.current);
        if (totalAway >= SKY_RETRY_AD_MS) {
          unlockNextRoundAfterAd();
          return;
        }
        const remaining = Math.max(1, Math.ceil((SKY_RETRY_AD_MS - totalAway) / 1000));
        setAdSecondsLeft(remaining);
        document.title = `⏳ ${remaining}s left — DramaWin`;
        return;
      }

      if (awayStartedAtRef.current !== null) {
        const sessionAway = Math.max(0, now - awayStartedAtRef.current);
        awayStartedAtRef.current = null;
        accumulatedAwayMsRef.current += sessionAway;
      }

      const totalVerifiedMs = accumulatedAwayMsRef.current;
      if (totalVerifiedMs >= SKY_RETRY_AD_MS) {
        unlockNextRoundAfterAd();
        return;
      }

      if (isReturning) {
        const elapsedSec = Math.floor(totalVerifiedMs / 1000);
        const remaining = Math.max(1, SKY_RETRY_AD_SECONDS - elapsedSec);
        setAdSecondsLeft(remaining);
        setAdRetryWarning(
          `Returned early (${elapsedSec}s/${SKY_RETRY_AD_SECONDS}s) — stay on the sponsor offer for ${SKY_RETRY_AD_SECONDS}s to unlock retry.`
        );
        if (typeof document !== 'undefined') {
          document.title = 'DramaWin';
        }
      }
    };

    const handleVisibilityChange = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden) {
        if (awayStartedAtRef.current === null) {
          awayStartedAtRef.current = Date.now();
        }
        setAdRetryWarning(null);
        evaluateElapsed(false);
      } else {
        evaluateElapsed(true);
      }
    };

    const handleWindowBlur = () => {
      if (!adRetryActiveRef.current) return;
      if (awayStartedAtRef.current === null) {
        awayStartedAtRef.current = Date.now();
      }
      setAdRetryWarning(null);
    };

    const handleWindowFocus = () => {
      if (!adRetryActiveRef.current) return;
      if (awayStartedAtRef.current !== null) {
        evaluateElapsed(true);
      }
    };

    const intervalId = window.setInterval(() => {
      if (!adRetryActiveRef.current) return;
      if (awayStartedAtRef.current !== null) {
        const total =
          accumulatedAwayMsRef.current + Math.max(0, Date.now() - awayStartedAtRef.current);
        if (total >= SKY_RETRY_AD_MS) {
          unlockNextRoundAfterAd();
          return;
        }
        const remaining = Math.max(
          1,
          Math.ceil((SKY_RETRY_AD_MS - total) / 1000)
        );
        setAdSecondsLeft(remaining);
        if (typeof document !== 'undefined') {
          document.title = `⏳ ${remaining}s left — DramaWin`;
        }
      }
    }, 200);

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      if (typeof document !== 'undefined') {
        document.title = 'DramaWin';
      }
    };
  }, [phase, adRetryActive, unlockNextRoundAfterAd]);

  const triggerFlap = useCallback(() => {
    if (phaseRef.current === 'lost' || phaseRef.current === 'won') return;
    setAdRetryUnlockedNotice(false);

    if (phaseRef.current === 'idle') {
      resetSimState('playing');
    } else {
      simRef.current.playerVy = SKY_FLAP_VY;
    }
    simRef.current.flapTimer = 0.24;

    // Spawn golden flap sparks
    const sparks = simRef.current.sparks;
    for (let i = 0; i < 6; i += 1) {
      sparks.push({
        x: simRef.current.playerX - 6 + (Math.random() - 0.5) * 6,
        y: simRef.current.playerY + 4 + (Math.random() - 0.5) * 6,
        vx: -45 - Math.random() * 55,
        vy: 35 + (Math.random() - 0.5) * 70,
        life: 0.34,
        maxLife: 0.34,
        color: i % 2 === 0 ? '#FBBF24' : '#FDA4AF',
        size: 1.8 + Math.random() * 1.6,
      });
    }
  }, [resetSimState]);

  // Keyboard support (Space / ArrowUp) while Sky Dash is active
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        if (phaseRef.current === 'idle' || phaseRef.current === 'playing') {
          e.preventDefault();
          triggerFlap();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerFlap]);

  // 60fps Canvas Render & Physics Loop (dynamically sized to full container height/width)
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const syncCanvasSize = () => {
      const rect = stage.getBoundingClientRect();
      const width = Math.max(240, Math.round(rect.width));
      const height = Math.max(260, Math.round(rect.height));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);

      // Keep bird & pillars large and undistorted on both tall mobile & wide desktop screens
      const viewScale = Math.min(1.55, Math.max(0.9, Math.min(width / 360, height / 350)));
      const worldW = width / viewScale;
      const worldH = height / viewScale;
      const playerX = Math.max(76, Math.min(160, Math.round(worldW * 0.27)));

      const sim = simRef.current;
      const prevH = sim.worldH || worldH;
      sim.worldW = worldW;
      sim.worldH = worldH;
      sim.viewScale = viewScale;
      sim.playerX = playerX;
      if (phaseRef.current === 'idle') {
        sim.playerY = worldH * 0.48;
      } else {
        sim.playerY = Math.max(24, Math.min(worldH - 28, sim.playerY * (worldH / prevH)));
      }
      // Spread stars cleanly across new canvas dimensions
      sim.stars = sim.stars.map((st, idx) => ({
        ...st,
        x: ((idx * 73) % Math.max(1, Math.floor(worldW))),
        y: 16 + ((idx * 97) % Math.max(1, Math.floor(worldH - 36))),
      }));
    };

    syncCanvasSize();
    const resizeObserver = new ResizeObserver(syncCanvasSize);
    resizeObserver.observe(stage);

    let rafId = 0;
    let lastTime = performance.now();

    const drawBirdCharacter = (
      cx: number,
      cy: number,
      tiltRad: number,
      wingAngleRad: number
    ) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tiltRad);
      ctx.scale(1.5, 1.5);

      // Tail feathers (crimson + gold)
      ctx.beginPath();
      ctx.moveTo(-10, -1);
      ctx.lineTo(-20, -6.5);
      ctx.lineTo(-16.5, -0.5);
      ctx.lineTo(-20.5, 4.5);
      ctx.lineTo(-10, 4);
      ctx.closePath();
      ctx.fillStyle = '#E11D48';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#FBBF24';
      ctx.stroke();

      // Cute top head crest feather
      ctx.beginPath();
      ctx.moveTo(-1, -9.5);
      ctx.quadraticCurveTo(-5, -15, -9, -12.5);
      ctx.quadraticCurveTo(-5.5, -9.5, -3.5, -8.5);
      ctx.closePath();
      ctx.fillStyle = '#E11D48';
      ctx.fill();

      // Rounded golden-crimson body
      const bodyGrad = ctx.createLinearGradient(0, -11, 0, 11);
      bodyGrad.addColorStop(0, '#FDE047');
      bodyGrad.addColorStop(0.55, '#F59E0B');
      bodyGrad.addColorStop(1, '#BE123C');
      ctx.beginPath();
      ctx.ellipse(0, 0, 13.5, 10.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#FEF08A';
      ctx.stroke();

      // Warm breast highlight
      ctx.beginPath();
      ctx.ellipse(4, 3.8, 7.5, 4.5, -0.15, 0, Math.PI);
      ctx.fillStyle = 'rgba(254, 240, 138, 0.45)';
      ctx.fill();

      // Orange beak (upper + lower)
      ctx.beginPath();
      ctx.moveTo(11, -2.8);
      ctx.lineTo(20, 0.5);
      ctx.lineTo(11, 2.2);
      ctx.closePath();
      ctx.fillStyle = '#F97316';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#FED7AA';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(11, 1.8);
      ctx.lineTo(17.5, 2.4);
      ctx.lineTo(11, 4.6);
      ctx.closePath();
      ctx.fillStyle = '#EA580C';
      ctx.fill();

      // Cute expressive eye
      ctx.beginPath();
      ctx.arc(6.2, -3.1, 3.7, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = '#4C0519';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(7.3, -3.1, 2.0, 0, Math.PI * 2);
      ctx.fillStyle = '#111827';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(8.0, -3.9, 0.85, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      // Animated flapping wing (pivots from shoulder)
      ctx.save();
      ctx.translate(-2.5, 0.8);
      ctx.rotate(wingAngleRad);
      const wingGrad = ctx.createLinearGradient(0, -6, 0, 7);
      wingGrad.addColorStop(0, '#FBBF24');
      wingGrad.addColorStop(1, '#E11D48');
      ctx.beginPath();
      ctx.moveTo(4, -2);
      ctx.quadraticCurveTo(-5, -7.5, -10.5, 0.5);
      ctx.quadraticCurveTo(-5, 7, 4.5, 3);
      ctx.closePath();
      ctx.fillStyle = wingGrad;
      ctx.fill();
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = '#FEF08A';
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.035, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      const sim = simRef.current;
      const worldW = sim.worldW;
      const worldH = sim.worldH;
      const playerX = sim.playerX;
      const totalScale = dpr * sim.viewScale;

      sim.elapsed += dt;
      if (sim.flashAlpha > 0) {
        sim.flashAlpha = Math.max(0, sim.flashAlpha - dt * 2.8);
      }
      if (sim.flapTimer > 0) {
        sim.flapTimer = Math.max(0, sim.flapTimer - dt);
      }

      // Scroll background stars smoothly in idle & playing
      if (phaseRef.current === 'idle' || phaseRef.current === 'playing') {
        for (const s of sim.stars) {
          s.x -= s.speed * dt;
          if (s.x < -2) {
            s.x = worldW + 2;
          }
        }
      }

      if (phaseRef.current === 'idle') {
        sim.playerY = worldH * 0.48 + Math.sin(sim.elapsed * 3.4) * 8;
      } else if (phaseRef.current === 'playing') {
        sim.playerVy = Math.min(SKY_MAX_VY, sim.playerVy + SKY_GRAVITY * dt);
        sim.playerY += sim.playerVy * dt;

        const speed = SKY_BASE_SPEED + Math.min(24, sim.gatesCleared * 3);

        // Move & recycle pipes
        for (const pipe of sim.pipes) {
          pipe.x -= speed * dt;

          if (!pipe.passed && pipe.x + SKY_PIPE_W < playerX - SKY_PLAYER_R) {
            pipe.passed = true;
            sim.gatesCleared += 1;
            sim.flashAlpha = 0.35;
            setGatesPassed(sim.gatesCleared);
            setBestGates((prev) => Math.max(prev, sim.gatesCleared));

            // Gate-cleared golden celebration burst
            for (let i = 0; i < 10; i += 1) {
              const ang = (Math.PI * 2 * i) / 10;
              sim.sparks.push({
                x: playerX + 8,
                y: sim.playerY,
                vx: Math.cos(ang) * (50 + Math.random() * 60),
                vy: Math.sin(ang) * (50 + Math.random() * 60),
                life: 0.48,
                maxLife: 0.48,
                color: i % 2 === 0 ? '#34D399' : '#FBBF24',
                size: 2.3,
              });
            }

            if (sim.gatesCleared >= SKY_TARGET_GATES) {
              phaseRef.current = 'won';
              setPhase('won');
            }
          }
        }

        const rightmostX = sim.pipes.reduce((maxX, p) => Math.max(maxX, p.x), worldW * 0.5);
        for (let i = 0; i < sim.pipes.length; i += 1) {
          if (sim.pipes[i].x + SKY_PIPE_W < -20) {
            sim.pipes[i] = spawnNextPipe(rightmostX + SKY_PIPE_SPACING);
          }
        }

        // Collision checks: ceiling (10px), floor (14px), and pillars
        let crashed =
          sim.playerY - SKY_PLAYER_R <= 10 || sim.playerY + SKY_PLAYER_R >= worldH - 14;

        if (!crashed) {
          for (const pipe of sim.pipes) {
            const withinX =
              playerX + SKY_PLAYER_R > pipe.x &&
              playerX - SKY_PLAYER_R < pipe.x + SKY_PIPE_W;
            if (withinX) {
              const topPipeBottom = pipe.gapY - SKY_PIPE_GAP / 2;
              const bottomPipeTop = pipe.gapY + SKY_PIPE_GAP / 2;
              if (
                sim.playerY - SKY_PLAYER_R < topPipeBottom ||
                sim.playerY + SKY_PLAYER_R > bottomPipeTop
              ) {
                crashed = true;
                break;
              }
            }
          }
        }

        if (crashed) {
          phaseRef.current = 'lost';
          sim.flashAlpha = 0.7;
          setBestGates((prev) => Math.max(prev, sim.gatesCleared));
          setPhase('lost');
          resetAdRetryTracking();
        }
      }

      // Update sparks
      for (let i = sim.sparks.length - 1; i >= 0; i -= 1) {
        const sp = sim.sparks[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.life -= dt;
        if (sp.life <= 0) {
          sim.sparks.splice(i, 1);
        }
      }

      // ---- Render Frame ----
      ctx.setTransform(totalScale, 0, 0, totalScale, 0, 0);

      // Deep dark crimson/obsidian sky gradient
      const bgGrad = ctx.createLinearGradient(0, 0, 0, worldH);
      bgGrad.addColorStop(0, '#09060A');
      bgGrad.addColorStop(0.55, '#16070E');
      bgGrad.addColorStop(1, '#240A12');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, worldW, worldH);

      // Subtle vertical parallax grid lines
      ctx.strokeStyle = 'rgba(225, 29, 72, 0.06)';
      ctx.lineWidth = 1;
      const gridOffset = (sim.elapsed * 40) % 48;
      for (let gx = -gridOffset; gx < worldW; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, worldH);
        ctx.stroke();
      }

      // Stars
      for (const s of sim.stars) {
        ctx.fillStyle = `rgba(253, 164, 175, ${s.alpha})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Neon Red/Gold Pillar Gates
      for (const pipe of sim.pipes) {
        const topH = Math.max(0, pipe.gapY - SKY_PIPE_GAP / 2);
        const botY = pipe.gapY + SKY_PIPE_GAP / 2;
        const botH = Math.max(0, worldH - botY - 14);

        const shaftGrad = ctx.createLinearGradient(pipe.x, 0, pipe.x + SKY_PIPE_W, 0);
        shaftGrad.addColorStop(0, '#4C0519');
        shaftGrad.addColorStop(0.45, '#E11D48');
        shaftGrad.addColorStop(1, '#881337');

        // Top Pillar
        if (topH > 10) {
          ctx.fillStyle = shaftGrad;
          ctx.fillRect(pipe.x, 10, SKY_PIPE_W, topH - 10);
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(pipe.x + 0.5, 10, SKY_PIPE_W - 1, topH - 10);

          // Gold lip cap
          ctx.fillStyle = '#FBBF24';
          ctx.fillRect(pipe.x - 3, topH - 8, SKY_PIPE_W + 6, 8);
        }

        // Bottom Pillar
        if (botH > 0) {
          ctx.fillStyle = shaftGrad;
          ctx.fillRect(pipe.x, botY, SKY_PIPE_W, botH);
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(pipe.x + 0.5, botY, SKY_PIPE_W - 1, botH);

          // Gold lip cap
          ctx.fillStyle = '#FBBF24';
          ctx.fillRect(pipe.x - 3, botY, SKY_PIPE_W + 6, 8);
        }
      }

      // Top & Bottom Danger Rails
      ctx.fillStyle = 'rgba(225, 29, 72, 0.25)';
      ctx.fillRect(0, 0, worldW, 10);
      ctx.fillRect(0, worldH - 14, worldW, 14);
      ctx.fillStyle = '#E11D48';
      ctx.fillRect(0, 9, worldW, 1.5);
      ctx.fillStyle = '#FBBF24';
      ctx.fillRect(0, worldH - 14, worldW, 2);

      // Sparks
      for (const sp of sim.sparks) {
        const alpha = Math.max(0, sp.life / sp.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Animated Golden-Crimson Bird Player
      const tilt =
        phaseRef.current === 'playing'
          ? Math.max(-0.48, Math.min(0.65, sim.playerVy / 500))
          : Math.sin(sim.elapsed * 3.4) * 0.08;

      const wingAngle =
        sim.flapTimer > 0
          ? -0.85 * Math.sin((sim.flapTimer / 0.24) * Math.PI)
          : phaseRef.current === 'idle'
            ? Math.sin(sim.elapsed * 9) * 0.3
            : Math.sin(sim.elapsed * 14) * 0.16;

      const glowGrad = ctx.createRadialGradient(
        playerX,
        sim.playerY,
        3,
        playerX,
        sim.playerY,
        38
      );
      glowGrad.addColorStop(0, 'rgba(253, 224, 71, 0.65)');
      glowGrad.addColorStop(0.5, 'rgba(225, 29, 72, 0.24)');
      glowGrad.addColorStop(1, 'rgba(225, 29, 72, 0)');
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(playerX, sim.playerY, 38, 0, Math.PI * 2);
      ctx.fill();

      drawBirdCharacter(playerX, sim.playerY, tilt, wingAngle);

      // Flash tint on gate clear or crash
      if (sim.flashAlpha > 0) {
        ctx.fillStyle =
          phaseRef.current === 'lost'
            ? `rgba(225, 29, 72, ${sim.flashAlpha * 0.45})`
            : `rgba(52, 211, 153, ${sim.flashAlpha * 0.3})`;
        ctx.fillRect(0, 0, worldW, worldH);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
    };
  }, [resetAdRetryTracking, spawnNextPipe]);

  const handleWatchAdToRetryClick = () => {
    const targetUrl = resolveSponsorLink(loadLocalAppConfig().sponsorAdUrl);
    adClickedAtRef.current = Date.now();
    awayStartedAtRef.current = Date.now();
    adRetryActiveRef.current = true;
    setAdRetryActive(true);
    setAdRetryWarning(null);
    setAdSecondsLeft(
      Math.max(1, SKY_RETRY_AD_SECONDS - Math.floor(accumulatedAwayMsRef.current / 1000))
    );

    try {
      const opened = window.open(targetUrl, '_blank', 'noopener,noreferrer');
      if (!opened) {
        setAdRetryWarning(
          'Allow pop-ups or tap again to open the sponsor offer tab for 10s.'
        );
      }
    } catch {
      setAdRetryWarning('Unable to open sponsor tab automatically.');
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Status & Gate Progress Row */}
      <div className="shrink-0 px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
        <div className="flex items-center gap-1.5 text-[#FDA4AF]">
          <span className="font-semibold">
            {gatesPassed}/{SKY_TARGET_GATES} Gates
          </span>
          <span aria-hidden="true" className="text-[#5C1D2E]">
            ·
          </span>
          <span className={canEarnCoins ? 'text-rose-300 font-semibold' : 'text-zinc-400'}>
            {canEarnCoins
              ? `+${SKY_REWARD_COINS} Coins`
              : dailyCapReached
                ? 'Cap Reached'
                : `Cooldown ${cooldownSecondsLeft}s`}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="h-7 px-2 rounded-lg bg-[#1A080E] border border-[#5C1D2E]/50 text-[#FBBF24] inline-flex items-center gap-1 font-bold text-[11px]">
            <Trophy className="w-3 h-3" />
            <span>Best {bestGates}/{SKY_TARGET_GATES}</span>
          </div>
        </div>
      </div>

      {/* Full-Height Edge-to-Edge 60fps HTML5 Canvas Stage */}
      <div
        ref={stageRef}
        className="relative flex-1 min-h-[300px] w-full overflow-hidden border-y border-[#5C1D2E]/50 bg-[#09060A] select-none"
      >
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            if (phase === 'idle' || phase === 'playing') {
              e.preventDefault();
              triggerFlap();
            }
          }}
          aria-label="Sky Dash game canvas — tap anywhere to flap"
          className="w-full h-full block touch-none cursor-pointer"
        />

        {/* Live In-Game Gate Counter Badge */}
        {phase === 'playing' && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full bg-[#0D0B0E]/80 border border-[#5C1D2E]/60 text-sm font-mono-num font-extrabold text-amber-300 shadow-lg">
            {gatesPassed} / {SKY_TARGET_GATES}
          </div>
        )}

        {/* Idle Start Overlay (Tap anywhere on canvas to launch) */}
        {phase === 'idle' && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-end pb-4 px-4 bg-gradient-to-t from-black/75 via-transparent to-transparent text-center">
            {adRetryUnlockedNotice && (
              <div className="mb-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[11px] font-bold">
                10s Sponsor Ad Verified — Ready to Fly!
              </div>
            )}
            <div className="px-3.5 py-2 rounded-xl bg-[#0D0B0E]/85 border border-[#E11D48]/50 backdrop-blur-sm">
              <p className="text-xs font-bold text-white">
                Tap Anywhere to Flap &amp; Fly
              </p>
              <p className="text-[11px] text-[#FDA4AF] mt-0.5">
                Clear {SKY_TARGET_GATES} pillar gates to win +{SKY_REWARD_COINS} Coins
              </p>
            </div>
          </div>
        )}

        {/* Crashed! Game Over Overlay with 10s Ad-Gated Retry */}
        {phase === 'lost' && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute inset-0 bg-[#0D0B0E]/88 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center space-y-3"
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-300 text-[11px] font-bold">
                <XCircle className="w-3.5 h-3.5" />
                <span>Crashed!</span>
              </div>
              <h3 className="text-base font-display font-extrabold text-white">
                Cleared {gatesPassed} of {SKY_TARGET_GATES} Gates
              </h3>
              <p className="text-[11px] text-zinc-300 max-w-xs mx-auto">
                Watch the sponsor offer for {SKY_RETRY_AD_SECONDS}s to unlock your next flight.
              </p>
            </div>

            {adRetryWarning && (
              <div className="w-full max-w-xs rounded-lg bg-amber-500/15 border border-amber-400/40 px-2.5 py-1.5 text-[11px] text-amber-200 flex items-center gap-1.5 text-left">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                <span>{adRetryWarning}</span>
              </div>
            )}

            {adRetryActive && !adRetryWarning && (
              <div className="w-full max-w-xs space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono-num text-[#FDA4AF]">
                  <span>Verifying sponsor visit...</span>
                  <span className="font-bold">{adSecondsLeft}s left</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#240A12] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#E11D48] to-[#FBBF24] transition-all duration-200"
                    style={{
                      width: `${Math.min(
                        100,
                        ((SKY_RETRY_AD_SECONDS - adSecondsLeft) / SKY_RETRY_AD_SECONDS) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleWatchAdToRetryClick}
              className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#E11D48] to-[#BE123C] hover:brightness-110 active:scale-[0.98] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-lg shadow-[#E11D48]/30 transition cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span>
                {adRetryActive
                  ? `Watch Ad to Retry (${adSecondsLeft}s left)`
                  : `Watch Ad to Retry (${SKY_RETRY_AD_SECONDS}s)`}
              </span>
            </button>
          </div>
        )}

        {/* Victory Overlay (8/8 Gates Cleared) */}
        {phase === 'won' && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute inset-0 bg-[#0D0B0E]/88 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center space-y-3"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 flex items-center justify-center">
              <Trophy className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <h3 className="text-base font-display font-extrabold text-white">
                {awardState.claiming
                  ? '8/8 Gates Cleared! Crediting...'
                  : awardState.awarded && awardState.awarded > 0
                    ? `8/8 Cleared! +${awardState.awarded} Coins`
                    : '8/8 Gates Cleared! (Practice)'}
              </h3>
              <p className="text-[11px] text-zinc-300">
                {awardState.awarded && awardState.awarded > 0
                  ? 'Added to your coin wallet.'
                  : awardState.reason === 'cap'
                    ? 'Daily arcade cap reached.'
                    : '1m cooldown active.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                resetAdRetryTracking();
                resetSimState('idle');
              }}
              className="min-h-[38px] px-4 rounded-xl bg-[#E11D48] hover:brightness-110 active:scale-[0.98] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-md shadow-[#E11D48]/30 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Play Again</span>
            </button>
          </div>
        )}
      </div>

      <p className="shrink-0 px-3 sm:px-5 py-2 text-[11px] text-center text-slate-400">
        {phase === 'lost'
          ? 'Complete the 10s sponsor ad check above to unlock your next run.'
          : 'Tap anywhere on the Sky Dash canvas (or press Space) to flap through 8 gates.'}
      </p>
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
      className="flex-1 min-h-0 w-full flex flex-col bg-[#12060A]"
    >
      {/* Compact Header + Segmented Game Switcher */}
      <div className="shrink-0 px-3 sm:px-5 py-2.5 border-b border-[#5C1D2E]/40 bg-[#1A080E]/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#E11D48]/15 border border-[#5C1D2E]/50 text-[#FDA4AF] flex items-center justify-center shrink-0">
            <Gamepad2 className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <h2
              id="memory-arcade-heading"
              className="text-xs sm:text-sm font-display font-bold text-white leading-tight"
            >
              Memory Arcade
            </h2>
            <div className="text-[10px] sm:text-[11px] text-zinc-400 font-mono-num flex items-center gap-1.5">
              <span>
                {dailyGameCoins.toLocaleString()}/{BOOST_DAILY_GAME_COIN_CAP.toLocaleString()}
              </span>
              <span aria-hidden="true">·</span>
              <span className={canEarnCoins ? 'text-emerald-300' : 'text-[#FDA4AF]'}>
                {dailyCapReached
                  ? 'Cap reached'
                  : cooldownSecondsLeft > 0
                    ? `${cooldownSecondsLeft}s cooldown`
                    : 'Ready'}
              </span>
            </div>
          </div>
        </div>

        {/* Segmented Control */}
        <div
          role="tablist"
          aria-label="Choose Memory Arcade mini-game"
          className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 shrink-0 max-w-full overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeGame === 'emoji-flip'}
            onClick={() => setActiveGame('emoji-flip')}
            className={`min-h-[32px] px-2.5 rounded-md text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-all cursor-pointer ${
              activeGame === 'emoji-flip'
                ? 'bg-[#E11D48] text-white shadow-sm'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            <Sparkles className="w-3 h-3 shrink-0" />
            <span>Emoji Flip +300</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeGame === 'neon-sequence'}
            onClick={() => setActiveGame('neon-sequence')}
            className={`min-h-[32px] px-2.5 rounded-md text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-all cursor-pointer ${
              activeGame === 'neon-sequence'
                ? 'bg-[#E11D48] text-white shadow-sm'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            <Grid2x2 className="w-3 h-3 shrink-0" />
            <span>Neon +250</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeGame === 'sky-dash'}
            onClick={() => setActiveGame('sky-dash')}
            className={`min-h-[32px] px-2.5 rounded-md text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-all cursor-pointer ${
              activeGame === 'sky-dash'
                ? 'bg-[#E11D48] text-white shadow-sm'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            <Star className="w-3 h-3 shrink-0" />
            <span>Sky Dash +350</span>
          </button>
        </div>
      </div>

      {/* Active Mini-Game Surface */}
      <div className="flex-1 min-h-0 w-full flex flex-col overflow-hidden">
        {activeGame === 'emoji-flip' ? (
          <DramaEmojiFlipGame
            canEarnCoins={canEarnCoins}
            cooldownSecondsLeft={cooldownSecondsLeft}
            dailyCapReached={dailyCapReached}
            onWin={(baseCoins) => onClaimArcadeWin('emoji-flip', baseCoins)}
          />
        ) : activeGame === 'neon-sequence' ? (
          <NeonSequenceGame
            canEarnCoins={canEarnCoins}
            cooldownSecondsLeft={cooldownSecondsLeft}
            dailyCapReached={dailyCapReached}
            onWin={(baseCoins) => onClaimArcadeWin('neon-sequence', baseCoins)}
          />
        ) : (
          <SkyDashGame
            canEarnCoins={canEarnCoins}
            cooldownSecondsLeft={cooldownSecondsLeft}
            dailyCapReached={dailyCapReached}
            onWin={(baseCoins) => onClaimArcadeWin('sky-dash', baseCoins)}
          />
        )}
      </div>

      <div className="shrink-0 px-3 sm:px-5 py-2 border-t border-[#5C1D2E]/40 bg-[#1A080E]/50 flex items-center justify-between text-[11px] text-zinc-400 font-mono-num">
        <span className="inline-flex items-center gap-1">
          <Coins className="w-3 h-3 text-[#FDA4AF]" />
          <span>Emoji Flip +300 · Neon +250 · Sky Dash +350</span>
        </span>
        <span>1m cooldown</span>
      </div>
    </section>
  );
};
