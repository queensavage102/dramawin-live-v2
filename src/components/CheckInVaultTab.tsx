import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Coins,
  Gift,
  Sparkles,
  Ticket,
  Trophy,
} from 'lucide-react';
import { getTodayDateKey } from '../constants';
import {
  CoinTransaction,
  LeaderboardPlayer,
  MysteryWinnerRecord,
  PlayerPrivate,
  WeekDayKey,
} from '../types';
import { DailyCheckInBox } from './DailyCheckInBox';
import { LeaderboardTab } from './LeaderboardTab';
import { MysteryRevealState, MysteryVaultCard } from './MysteryVaultCard';
import { playJackpotFanfareFX } from './CoinStoreModal';
import { getStoredPromoCodes } from '../utils/promoCodes';

const PROMO_CODES_STORAGE_KEY = 'dramawin_redeemed_promo_codes_v1';

function loadRedeemedPromoCodes(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PROMO_CODES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((c) => String(c || '').trim().toUpperCase()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

function saveRedeemedPromoCode(code: string): string[] {
  const clean = code.trim().toUpperCase();
  const next = Array.from(new Set([...loadRedeemedPromoCodes(), clean]));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PROMO_CODES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

interface CheckInVaultTabProps {
  privateState: PlayerPrivate;
  sponsorAdUrl?: string;
  openedBoxesOverride?: number[];
  mysteryReveal: MysteryRevealState | null;
  pendingGiftBox?: {
    boxNumber: number;
    secondsLeft: number;
    progress?: number;
  } | null;
  voucherModal: {
    winner: MysteryWinnerRecord;
    newPoolPrizeZar?: number;
  } | null;
  players: LeaderboardPlayer[];
  currentUserId: string;
  poolPrizeZar: number;
  rolloverAmountZar: number;
  lastPoolWinnerSummary: string;
  qualifiedCount: number;
  qualificationThreshold: number;
  streakActivityDates?: string[];
  transactions?: CoinTransaction[];
  onSundayZeroTick?: () => void;
  onCompleteCheckIn: (dayKey: WeekDayKey, rewardCoins: number) => Promise<void>;
  onStartSponsorReward?: (
    rewardAction?: () => Promise<void>,
    options?: {
      claimLabel?: string;
      readyHeadline?: string;
      countdownSeconds?: number;
      autoClaimOnComplete?: boolean;
    }
  ) => void;
  onOpenMysteryBox: (boxNumber: number) => void;
  onDismissVoucherModal: () => void;
  onRedeemPromoCode?: (
    code: string,
    rewardCoins: number
  ) => Promise<{ credited: boolean; alreadyClaimed?: boolean }>;
}

export const CheckInVaultTab: React.FC<CheckInVaultTabProps> = ({
  privateState,
  sponsorAdUrl,
  openedBoxesOverride,
  mysteryReveal,
  pendingGiftBox,
  voucherModal,
  players,
  currentUserId,
  poolPrizeZar,
  rolloverAmountZar,
  lastPoolWinnerSummary,
  qualifiedCount,
  qualificationThreshold,
  streakActivityDates = [],
  transactions = [],
  onSundayZeroTick,
  onCompleteCheckIn,
  onStartSponsorReward,
  onOpenMysteryBox,
  onDismissVoucherModal,
  onRedeemPromoCode,
}) => {
  const [subView, setSubView] = useState<'gifts' | 'leaderboard'>('gifts');
  const [promoInput, setPromoInput] = useState('');
  const [claimingPromo, setClaimingPromo] = useState(false);
  const [redeemedCodes, setRedeemedCodes] = useState<string[]>(() =>
    loadRedeemedPromoCodes()
  );
  const [promoStatus, setPromoStatus] = useState<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);
  const todayKey = getTodayDateKey();

  const handlePromoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (claimingPromo) return;

    const cleanCode = promoInput.trim().toUpperCase();
    if (!cleanCode) {
      setPromoStatus({
        tone: 'error',
        message: 'Please enter a promo code to claim.',
      });
      return;
    }

    const matchedItem = getStoredPromoCodes().find(
      (p) => p.code.toUpperCase() === cleanCode
    );
    const rewardCoins = matchedItem ? matchedItem.coins : 0;
    if (!matchedItem || rewardCoins <= 0) {
      setPromoStatus({
        tone: 'error',
        message: `Invalid promo code "${cleanCode}". Check the code and try again.`,
      });
      return;
    }

    const taskKey = `promo_${cleanCode.toLowerCase()}`;
    const alreadyInStorage =
      redeemedCodes.includes(cleanCode) ||
      loadRedeemedPromoCodes().includes(cleanCode) ||
      Boolean(privateState.claimedTasks?.[taskKey]);

    if (alreadyInStorage) {
      setRedeemedCodes(saveRedeemedPromoCode(cleanCode));
      setPromoStatus({
        tone: 'error',
        message: `Promo code "${cleanCode}" has already been claimed on this account.`,
      });
      return;
    }

    setClaimingPromo(true);
    try {
      if (onRedeemPromoCode) {
        const res = await onRedeemPromoCode(cleanCode, rewardCoins);
        if (res.alreadyClaimed || !res.credited) {
          setRedeemedCodes(saveRedeemedPromoCode(cleanCode));
          setPromoStatus({
            tone: 'error',
            message: `Promo code "${cleanCode}" has already been claimed on this account.`,
          });
          return;
        }
      }

      playJackpotFanfareFX();
      setRedeemedCodes(saveRedeemedPromoCode(cleanCode));
      setPromoInput('');
      setPromoStatus({
        tone: 'success',
        message: `Success! +${rewardCoins.toLocaleString()} Coins Added! (${cleanCode})`,
      });
    } catch (err) {
      setPromoStatus({
        tone: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to redeem that promo code right now. Please try again.',
      });
    } finally {
      setClaimingPromo(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Redeem Promo Code Card (Deep Navy, Electric Purple & Gold Theme) */}
      <section
        aria-label="Redeem Promo Code"
        className="relative overflow-hidden rounded-2xl border border-[#FACC15]/45 bg-gradient-to-br from-[#0F172A] via-[#1E1348] to-[#0B1120] p-4 shadow-[0_12px_32px_rgba(15,23,42,0.75),0_0_24px_rgba(124,58,237,0.22)] ring-1 ring-inset ring-white/10 space-y-3"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-10 w-36 h-36 rounded-full bg-purple-600/20 blur-2xl"
        />

        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#4C1D95] border border-[#FACC15]/60 text-[#FEF08A] flex items-center justify-center shadow-[0_0_14px_rgba(124,58,237,0.55)] shrink-0">
              <Ticket className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-display font-extrabold text-white tracking-tight truncate">
                Redeem Promo Code
              </h2>
              <p className="text-[11px] text-purple-200/80 truncate">
                Unlock instant bonus Coins with official DramaWin codes
              </p>
            </div>
          </div>

          <span className="px-2.5 py-1 rounded-full bg-[#FACC15]/15 border border-[#FACC15]/50 text-[10px] font-black uppercase tracking-wider text-[#FDE047] inline-flex items-center gap-1 shrink-0">
            <Coins className="w-3 h-3" />
            <span>Bonus</span>
          </span>
        </div>

        <form
          onSubmit={(e) => void handlePromoSubmit(e)}
          className="relative z-10 flex items-center gap-2"
        >
          <input
            type="text"
            value={promoInput}
            onChange={(e) => {
              setPromoInput(e.target.value);
              if (promoStatus) setPromoStatus(null);
            }}
            placeholder="Enter Promo Code"
            aria-label="Enter Promo Code"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            className="flex-1 min-w-0 min-h-[44px] rounded-xl bg-[#070B19]/90 border border-purple-400/45 focus:border-[#FACC15] px-3.5 text-xs sm:text-sm font-bold uppercase tracking-wider text-white placeholder:normal-case placeholder:tracking-normal placeholder:font-medium placeholder:text-slate-400 outline-none transition"
          />
          <button
            type="submit"
            disabled={claimingPromo}
            className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-gradient-to-r from-[#FACC15] via-[#F59E0B] to-[#EAB308] border border-[#FEF08A] text-[#181307] text-xs sm:text-sm font-black inline-flex items-center justify-center gap-1.5 shadow-[0_0_18px_rgba(250,204,21,0.45)] hover:brightness-105 active:scale-[0.98] disabled:opacity-60 transition cursor-pointer shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{claimingPromo ? 'Claiming...' : 'Claim'}</span>
          </button>
        </form>

        {promoStatus && (
          <div
            role={promoStatus.tone === 'error' ? 'alert' : 'status'}
            className={`relative z-10 rounded-xl px-3 py-2.5 text-xs font-bold flex items-center gap-2 border ${
              promoStatus.tone === 'success'
                ? 'bg-emerald-950/85 border-emerald-400/65 text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.2)]'
                : 'bg-rose-950/85 border-rose-400/65 text-rose-200'
            }`}
          >
            {promoStatus.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{promoStatus.message}</span>
          </div>
        )}

        <div className="relative z-10 pt-1 text-center">
          <a
            href="https://t.me"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] font-bold text-amber-300 hover:text-amber-200 underline underline-offset-4 inline-flex items-center gap-1 transition cursor-pointer"
          >
            <span>Follow our Telegram for secret promo codes →</span>
          </a>
        </div>
      </section>

      {/* Sub-Navigation inside Rewards Tab */}
      <div
        role="tablist"
        aria-label="Rewards sections"
        className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#111116] border border-white/[0.08]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subView === 'gifts'}
          onClick={() => setSubView('gifts')}
          className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
            subView === 'gifts'
              ? 'bg-gradient-to-r from-amber-400 to-fuchsia-500 text-zinc-950 shadow'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Gift className="w-4 h-4" />
          <span>Gifts &amp; Daily Streak</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subView === 'leaderboard'}
          onClick={() => setSubView('leaderboard')}
          className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
            subView === 'leaderboard'
              ? 'bg-gradient-to-r from-amber-400 to-fuchsia-500 text-zinc-950 shadow'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Trophy className="w-4 h-4" />
          <span>Weekly Leaderboard</span>
        </button>
      </div>

      {subView === 'gifts' ? (
        <div className="space-y-4">
          <DailyCheckInBox
            privateState={privateState}
            sponsorAdUrl={sponsorAdUrl}
            onCompleteCheckIn={onCompleteCheckIn}
            onStartSponsorReward={onStartSponsorReward}
          />

          <MysteryVaultCard
            privateState={privateState}
            todayKey={todayKey}
            openedBoxesOverride={openedBoxesOverride}
            mysteryReveal={mysteryReveal}
            pendingGiftBox={pendingGiftBox}
            voucherModal={voucherModal}
            onOpenMysteryBox={onOpenMysteryBox}
            onDismissVoucherModal={onDismissVoucherModal}
          />
        </div>
      ) : (
        <LeaderboardTab
          players={players}
          currentUserId={currentUserId}
          poolPrizeZar={poolPrizeZar}
          rolloverAmountZar={rolloverAmountZar}
          lastPoolWinnerSummary={lastPoolWinnerSummary}
          qualifiedCount={qualifiedCount}
          qualificationThreshold={qualificationThreshold}
          streakActivityDates={streakActivityDates}
          transactions={transactions}
          onSundayZeroTick={onSundayZeroTick}
        />
      )}
    </div>
  );
};
