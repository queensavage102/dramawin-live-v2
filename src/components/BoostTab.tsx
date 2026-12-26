import React, { useState } from 'react';
import {
  Check,
  Coins,
  Loader2,
  MessageCircle,
  Play,
  Send,
  Zap,
} from 'lucide-react';
import { BoostTrackerState } from '../utils/localState';
import { sanitizeWhatsappChannelUrl } from '../constants';

const TELEGRAM_CHANNEL_URL = 'https://t.me/DramaWinStream';

interface BoostTabProps {
  coins: number;
  adWatchCount: number;
  boostState: BoostTrackerState;
  claimedTasks?: Record<string, boolean>;
  telegramClaimed?: boolean;
  whatsappChannelClaimed?: boolean;
  whatsappChannelUrl?: string;
  onOpenWatch5AdsModal: () => void;
  onJoinTelegramChannel: () => Promise<void>;
  onFollowWhatsappChannel: () => Promise<void>;
  onOpenCoinStore?: () => void;
}

export const BoostTab: React.FC<BoostTabProps> = ({
  coins,
  adWatchCount,
  boostState,
  claimedTasks = {},
  telegramClaimed = false,
  whatsappChannelClaimed = false,
  whatsappChannelUrl,
  onOpenWatch5AdsModal,
  onJoinTelegramChannel,
  onFollowWhatsappChannel,
  onOpenCoinStore,
}) => {
  const resolvedWhatsappChannelUrl = sanitizeWhatsappChannelUrl(whatsappChannelUrl);
  const [joiningTelegram, setJoiningTelegram] = useState(false);
  const [joiningWhatsapp, setJoiningWhatsapp] = useState(false);

  const safeAdWatchCount = Math.min(5, Math.max(0, Math.floor(adWatchCount || 0)));
  const isTelegramDone = Boolean(
    telegramClaimed ||
      claimedTasks.tg_join ||
      boostState.claimedTasks?.tg_join ||
      boostState.telegramClaimed
  );
  const isWhatsappChannelDone = Boolean(
    whatsappChannelClaimed ||
      claimedTasks.whatsapp_channel ||
      boostState.claimedTasks?.whatsapp_channel
  );

  const handleJoinTelegramClick = () => {
    if (isTelegramDone || joiningTelegram) return;
    setJoiningTelegram(true);
    void onJoinTelegramChannel().finally(() => {
      setJoiningTelegram(false);
    });
  };

  const handleFollowWhatsappClick = () => {
    if (isWhatsappChannelDone || joiningWhatsapp) return;
    setJoiningWhatsapp(true);
    void onFollowWhatsappChannel().finally(() => {
      setJoiningWhatsapp(false);
    });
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
      <section aria-label="Quick earn actions" className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {/* Card 1: Watch 5 Ads (+2,000) */}
        <article className="col-span-2 sm:col-span-1 rounded-2xl bg-gradient-to-br from-[#2E0D17] to-[#240A12] border border-[#5C1D2E]/50 p-3 flex flex-col justify-between gap-2.5 shadow-lg shadow-black/35">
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

        {/* Card 3: Follow WhatsApp Channel (+500) */}
        <article className="rounded-2xl bg-gradient-to-br from-[#2E0D17] to-[#240A12] border border-[#5C1D2E]/50 p-3 flex flex-col justify-between gap-2.5 shadow-lg shadow-black/35">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <div className="w-8 h-8 rounded-lg bg-[#E11D48]/15 border border-[#5C1D2E]/50 text-[#FDA4AF] flex items-center justify-center shrink-0">
                <MessageCircle className="w-4 h-4" />
              </div>
              <span className="font-mono-num text-[11px] font-bold text-[#FDA4AF] whitespace-nowrap">
                +500
              </span>
            </div>

            <div>
              <h2 className="text-xs sm:text-sm font-display font-bold text-white leading-snug">
                Follow WhatsApp Channel (+500)
              </h2>
              <p className="text-[11px] text-zinc-400 leading-snug mt-0.5">
                Episode alerts &amp; bonus drops
              </p>
            </div>
          </div>

          <a
            href={resolvedWhatsappChannelUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleFollowWhatsappClick}
            className={`min-h-[38px] w-full px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
              isWhatsappChannelDone
                ? 'bg-[#0D0B0E] border border-emerald-500/40 text-emerald-300 hover:border-emerald-400/70'
                : 'bg-[#E11D48] text-white shadow-md shadow-[#E11D48]/25 hover:brightness-110 active:scale-[0.98]'
            }`}
          >
            {joiningWhatsapp ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : isWhatsappChannelDone ? (
              <Check className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <MessageCircle className="w-3 h-3 shrink-0" />
            )}
            <span>
              {joiningWhatsapp
                ? 'Crediting...'
                : isWhatsappChannelDone
                  ? 'Joined (+500)'
                  : 'Follow Channel'}
            </span>
          </a>
        </article>
      </section>
    </div>
  );
};
