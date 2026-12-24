import React, { useState } from 'react';
import {
  Check,
  Coins,
  Film,
  Loader2,
  Play,
  Send,
  Zap,
} from 'lucide-react';
import { BoostTrackerState } from '../utils/localState';

const TELEGRAM_CHANNEL_URL = 'https://t.me/DramaWinStream';
const SERIES_REQUEST_WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit';
const SERIES_REQUEST_ACCESS_KEY = '1cf6a6bd-bbe1-44ae-94ca-5ee93136033e';

interface BoostTabProps {
  coins: number;
  adWatchCount: number;
  boostState: BoostTrackerState;
  claimedTasks?: Record<string, boolean>;
  telegramClaimed?: boolean;
  onOpenWatch5AdsModal: () => void;
  onJoinTelegramChannel: () => Promise<void>;
  onOpenCoinStore?: () => void;
  trackingId?: string;
  playerName?: string;
  onSeriesRequestReward?: () => Promise<boolean>;
}

export const BoostTab: React.FC<BoostTabProps> = ({
  coins,
  adWatchCount,
  boostState,
  claimedTasks = {},
  telegramClaimed = false,
  onOpenWatch5AdsModal,
  onJoinTelegramChannel,
  onOpenCoinStore,
  trackingId = '',
  playerName = 'Player',
  onSeriesRequestReward,
}) => {
  const [joiningTelegram, setJoiningTelegram] = useState(false);
  const [requestTitle, setRequestTitle] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [requestStatusMsg, setRequestStatusMsg] = useState<string | null>(null);

  const safeAdWatchCount = Math.min(5, Math.max(0, Math.floor(adWatchCount || 0)));
  const isTelegramDone = Boolean(
    telegramClaimed ||
      claimedTasks.tg_join ||
      boostState.claimedTasks?.tg_join ||
      boostState.telegramClaimed
  );

  const handleJoinTelegramClick = () => {
    if (isTelegramDone || joiningTelegram) return;
    setJoiningTelegram(true);
    void onJoinTelegramChannel().finally(() => {
      setJoiningTelegram(false);
    });
  };

  const handleSubmitSeriesRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setRequestError(null);
    setRequestStatusMsg(null);
    const cleanedTitle = requestTitle.trim();
    if (cleanedTitle.length < 2) {
      setRequestError('Please type a drama, anime, or series title.');
      return;
    }

    setSubmittingRequest(true);
    try {
      const response = await fetch(SERIES_REQUEST_WEB3FORMS_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          access_key: SERIES_REQUEST_ACCESS_KEY,
          subject: 'New DramaWin Series Request',
          from_name: 'DramaWin App',
          message: [
            `Requested Series / Movie Title: ${cleanedTitle}`,
            `Player Tracking ID: ${trackingId}`,
            `Player Name: ${playerName || 'Player'}`,
          ].join('\n'),
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        success?: boolean;
        message?: string;
      } | null;

      if (!response.ok || (payload && payload.success === false)) {
        throw new Error(payload?.message || `HTTP ${response.status}`);
      }

      setRequestTitle('');
      const awarded = onSeriesRequestReward ? await onSeriesRequestReward() : false;
      setRequestStatusMsg(
        awarded
          ? 'Request sent! +250 Coins added to your wallet.'
          : 'Request sent! Thanks for another suggestion.'
      );
      window.setTimeout(() => setRequestStatusMsg(null), 4000);
    } catch {
      setRequestError('Could not send your request right now. Please try again.');
    } finally {
      setSubmittingRequest(false);
    }
  };

  return (
    <div className="bg-[#0D0B0E] text-slate-100 rounded-2xl p-2.5 sm:p-4 space-y-3 max-w-3xl mx-auto w-full">
      {/* Top 'Boost & Earn' Bar */}
      <header className="rounded-2xl bg-[#240A12] border border-[#5C1D2E]/50 py-2.5 px-3 sm:px-4 flex items-center justify-between gap-2 shadow-lg shadow-black/40">
        <h1 className="text-base sm:text-lg font-display font-bold text-white tracking-tight whitespace-nowrap shrink-0">
          Boost &amp; Earn
        </h1>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onOpenCoinStore && (
            <button
              type="button"
              onClick={onOpenCoinStore}
              className="min-h-[32px] px-2.5 sm:px-3 rounded-xl bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white text-[11px] sm:text-xs font-black whitespace-nowrap shrink-0 hover:brightness-110 active:scale-95 transition cursor-pointer"
            >
              Buy Coins
            </button>
          )}
          <div className="shrink-0 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 px-2 sm:px-2.5 py-1 flex items-center gap-1.5 font-mono-num">
            <div className="w-5 h-5 rounded-md bg-gradient-to-br from-[#E11D48] to-[#FF6B00] text-white flex items-center justify-center shrink-0">
              <Coins className="w-3 h-3" />
            </div>
            <span className="text-xs sm:text-sm font-extrabold text-white whitespace-nowrap tabular-nums">
              {coins.toLocaleString()}
              <span className="hidden min-[360px]:inline"> Coins</span>
            </span>
          </div>
        </div>
      </header>

      {/* Quick Earn Tasks Grid */}
      <section aria-label="Quick earn actions" className="grid grid-cols-2 gap-2.5">
        {/* Card 1: Watch 5 Ads (+2,000) */}
        <article className="rounded-2xl bg-gradient-to-br from-[#2E0D17] to-[#240A12] border border-[#5C1D2E]/50 p-3 flex flex-col justify-between gap-2.5 shadow-lg shadow-black/35">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <div className="w-8 h-8 rounded-lg bg-[#E11D48]/15 border border-[#5C1D2E]/50 text-[#FDA4AF] flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" />
              </div>
              <span className="font-mono-num text-[11px] font-bold text-[#FDA4AF] whitespace-nowrap">
                {safeAdWatchCount}/5
              </span>
            </div>

            <div>
              <h2 className="text-xs sm:text-sm font-display font-bold text-white leading-snug">
                Watch 5 Ads (+2,000)
              </h2>
              <p className="text-[11px] text-zinc-400 leading-snug mt-0.5">
                Stay 20s per ad to unlock bonus
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="h-1.5 w-full rounded-full bg-[#0D0B0E] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#E11D48] to-[#FF6B00] transition-all duration-300"
                style={{ width: `${(safeAdWatchCount / 5) * 100}%` }}
              />
            </div>

            <button
              type="button"
              onClick={onOpenWatch5AdsModal}
              className="min-h-[38px] w-full px-2.5 rounded-xl bg-[#E11D48] hover:brightness-110 active:scale-[0.98] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-md shadow-[#E11D48]/25 transition-all whitespace-nowrap cursor-pointer"
            >
              <Play className="w-3 h-3 fill-current shrink-0" />
              <span>Watch Ad ({safeAdWatchCount}/5)</span>
            </button>
          </div>
        </article>

        {/* Card 2: Join Telegram (+500) */}
        <article className="rounded-2xl bg-gradient-to-br from-[#2E0D17] to-[#240A12] border border-[#5C1D2E]/50 p-3 flex flex-col justify-between gap-2.5 shadow-lg shadow-black/35">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <div className="w-8 h-8 rounded-lg bg-[#E11D48]/15 border border-[#5C1D2E]/50 text-[#FDA4AF] flex items-center justify-center shrink-0">
                <Send className="w-4 h-4" />
              </div>
              <span className="font-mono-num text-[11px] font-bold text-[#FDA4AF] whitespace-nowrap">
                +500
              </span>
            </div>

            <div>
              <h2 className="text-xs sm:text-sm font-display font-bold text-white leading-snug">
                Join Telegram (+500)
              </h2>
              <p className="text-[11px] text-zinc-400 leading-snug mt-0.5">
                Free coin drops &amp; lobby codes
              </p>
            </div>
          </div>

          <a
            href={TELEGRAM_CHANNEL_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleJoinTelegramClick}
            className={`min-h-[38px] w-full px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
              isTelegramDone
                ? 'bg-[#0D0B0E] border border-emerald-500/40 text-emerald-300 hover:border-emerald-400/70'
                : 'bg-[#E11D48] text-white shadow-md shadow-[#E11D48]/25 hover:brightness-110 active:scale-[0.98]'
            }`}
          >
            {joiningTelegram ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : isTelegramDone ? (
              <Check className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Send className="w-3 h-3 shrink-0" />
            )}
            <span>
              {joiningTelegram
                ? 'Crediting...'
                : isTelegramDone
                  ? 'Joined (+500)'
                  : 'Join Channel'}
            </span>
          </a>
        </article>
      </section>

      {/* Request a Series / Movie (+250 Coins) */}
      {onSeriesRequestReward && (
        <section
          aria-labelledby="boost-request-series-heading"
          className="rounded-2xl p-3.5 border border-[#5C1D2E]/50 bg-gradient-to-br from-[#2E0D17] via-[#240A12] to-[#1C070E] space-y-2.5 shadow-lg shadow-black/40"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#E11D48]/15 border border-[#5C1D2E]/50 text-[#FDA4AF] flex items-center justify-center shrink-0">
                <Film className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2
                  id="boost-request-series-heading"
                  className="text-xs sm:text-sm font-display font-bold text-white leading-tight"
                >
                  Request a Series / Movie
                </h2>
                <p className="text-[11px] text-zinc-400">
                  Tell us what show to add next
                </p>
              </div>
            </div>

            {boostState.seriesRequestBonusClaimed ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono-num font-bold text-emerald-300 bg-emerald-950/40 border border-emerald-500/40 px-2 py-0.5 rounded-full whitespace-nowrap">
                <Check className="w-3 h-3" />
                <span>+250 Claimed</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono-num font-extrabold text-[#FDA4AF] bg-[#E11D48]/20 border border-[#5C1D2E]/50 px-2 py-0.5 rounded-full whitespace-nowrap">
                +250 Coins · 1st Request
              </span>
            )}
          </div>

          <form
            onSubmit={(e) => void handleSubmitSeriesRequest(e)}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={requestTitle}
              onChange={(e) => setRequestTitle(e.target.value)}
              maxLength={120}
              placeholder="Type a drama, anime, or series title..."
              aria-label="Series or movie title request"
              className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 focus:border-[#E11D48] text-xs text-white placeholder:text-zinc-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={submittingRequest}
              className="min-h-[40px] px-4 rounded-xl bg-[#E11D48] hover:brightness-110 active:scale-[0.98] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {submittingRequest ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Submit</span>
                </>
              )}
            </button>
          </form>

          {requestError && (
            <p className="text-[11px] text-rose-400 font-medium">{requestError}</p>
          )}
          {requestStatusMsg && (
            <p className="text-[11px] text-emerald-300 font-medium">{requestStatusMsg}</p>
          )}
        </section>
      )}
    </div>
  );
};
