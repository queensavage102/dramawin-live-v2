import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  Film,
  Fingerprint,
  Loader2,
  RotateCcw,
  Send,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { BRAND_NAME } from '../constants';
import { LeaderboardPlayer } from '../types';
import { BoostTrackerState } from '../utils/localState';
import {
  initAnalyticsVisit,
  isAnalyticsOptedOut,
  setAnalyticsOptedOut,
} from '../services/analyticsService';
import CreatorSubmissionForm from './CreatorSubmissionForm';

const SERIES_REQUEST_WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit';
const SERIES_REQUEST_ACCESS_KEY = '1cf6a6bd-bbe1-44ae-94ca-5ee93136033e';

type LegalModalType = 'privacy' | 'terms' | null;

interface MeSettingsModalProps {
  open: boolean;
  onClose: () => void;
  player: LeaderboardPlayer;
  trackingId: string;
  boostState: BoostTrackerState;
  onSeriesRequestReward: () => Promise<boolean>;
  onResetHumanCheck?: () => void;
}

export const MeSettingsModal: React.FC<MeSettingsModalProps> = ({
  open,
  onClose,
  player,
  trackingId,
  boostState,
  onSeriesRequestReward,
  onResetHumanCheck,
}) => {
  const [copiedId, setCopiedId] = useState(false);
  const [requestTitle, setRequestTitle] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [requestStatusMsg, setRequestStatusMsg] = useState<string | null>(null);
  const [legalModal, setLegalModal] = useState<LegalModalType>(null);
  const [analyticsOptOut, setAnalyticsOptOut] = useState<boolean>(() => isAnalyticsOptedOut());

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (legalModal) {
          setLegalModal(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, legalModal, onClose]);

  if (!open) return null;

  const copyTextToClipboard = async (value: string) => {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return;
    }
    const el = document.createElement('textarea');
    el.value = value;
    el.setAttribute('readonly', '');
    el.className = 'sr-only';
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
  };

  const handleCopyTrackingId = async () => {
    if (!trackingId) return;
    try {
      await copyTextToClipboard(trackingId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2200);
    } catch {
      // Ignore clipboard failures
    }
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
            `Player Name: ${player.username || 'Player'}`,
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
      const awarded = await onSeriesRequestReward();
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
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        onClick={onClose}
        className="fixed inset-0 z-[75] bg-black/85 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-2xl max-h-[88dvh] rounded-2xl bg-[#0D0D12] border border-white/12 shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Sticky Modal Header */}
          <div className="px-4 py-3 border-b border-white/[0.08] bg-[#111118] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-amber-400/15 border border-amber-400/35 flex items-center justify-center text-amber-300 shrink-0">
                <Settings className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2
                  id="settings-modal-title"
                  className="text-sm sm:text-base font-bold text-white leading-tight truncate"
                >
                  Settings &amp; Account
                </h2>
                <p className="text-[11px] text-zinc-400 truncate">
                  Tracking ID, requests, creator uploads &amp; privacy
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Settings"
              className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 flex items-center justify-center cursor-pointer shrink-0 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Settings Body */}
          <div className="p-3 sm:p-4 overflow-y-auto space-y-3">
            {/* 1. Player Tracking ID Details */}
            <section className="rounded-xl p-3.5 border border-[#D4AF37]/35 bg-gradient-to-br from-[#14110A] via-[#0D0D12] to-[#0A0A0E] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg gold-gradient-bg text-[#181307] flex items-center justify-center shrink-0">
                    <Fingerprint className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-[#F6F2E9] leading-tight">
                      Player Tracking ID
                    </h3>
                    <p className="text-[10px] text-[#A69F91]">
                      Permanent Offerwall &amp; VIP Support identifier
                    </p>
                  </div>
                </div>
                <span className="text-[9.5px] font-bold uppercase tracking-wider text-[#E8C96D] bg-[#D4AF37]/10 border border-[#D4AF37]/30 px-2 py-0.5 rounded-md shrink-0">
                  Verified Sync
                </span>
              </div>

              <div className="flex items-stretch gap-2">
                <div className="flex-1 min-h-[38px] px-3 rounded-lg bg-[#070709] border border-[#D4AF37]/25 flex items-center justify-between gap-2 overflow-hidden">
                  <span className="text-[10px] uppercase tracking-wider text-[#8D867A] shrink-0">
                    ID
                  </span>
                  <code className="font-mono-num text-xs sm:text-sm font-bold tracking-wide text-[#FCE7A2] truncate select-all">
                    {trackingId}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyTrackingId()}
                  className="min-h-[38px] px-3.5 rounded-lg gold-gradient-bg text-[#181307] font-bold text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 hover:brightness-105 active:scale-[0.98] transition cursor-pointer"
                >
                  {copiedId ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy ID</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-[10px] text-[#8D867A] leading-snug">
                Keep this ID handy for partner offerwall quests or VIP Support so your virtual Coins credit accurately.
              </p>
            </section>

            {/* 2. Request a Series / Movie */}
            <section
              aria-labelledby="settings-request-series-heading"
              className="rounded-xl p-3.5 border border-[#D4AF37]/30 bg-gradient-to-br from-[#141008] via-[#100F14] to-[#0A0A0E] space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-[#D4AF37]/40 text-[#FCE7A2] flex items-center justify-center shrink-0">
                    <Film className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <h3
                      id="settings-request-series-heading"
                      className="text-xs sm:text-sm font-bold text-[#F6F2E9] leading-tight"
                    >
                      Request a Series / Movie
                    </h3>
                    <p className="text-[10px] text-[#A69F91]">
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
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono-num font-extrabold text-[#181307] gold-gradient-bg px-2 py-0.5 rounded-full whitespace-nowrap">
                    +250 Coins · 1st Request
                  </span>
                )}
              </div>

              <form onSubmit={(e) => void handleSubmitSeriesRequest(e)} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={requestTitle}
                  onChange={(e) => setRequestTitle(e.target.value)}
                  maxLength={120}
                  placeholder="Type a drama, anime, or series title..."
                  aria-label="Series or movie title request"
                  className="flex-1 min-h-[38px] px-3 rounded-lg bg-[#070709] border border-[#D4AF37]/25 focus:border-[#D4AF37] text-xs text-[#F6F2E9] placeholder:text-[#7A746A] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submittingRequest}
                  className="min-h-[38px] px-3.5 rounded-lg gold-gradient-bg text-[#181307] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 hover:brightness-105 active:scale-[0.98] transition cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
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

            {/* 3. Submit Series for Review (Creator Partner Portal) */}
            <CreatorSubmissionForm />

            {/* 4. Privacy & Terms */}
            <section className="rounded-xl p-3.5 border border-white/10 bg-[#0A0A0F] space-y-2.5">
              <div className="space-y-0.5">
                <h3 className="text-xs sm:text-sm font-bold text-[#E8C96D]">
                  Privacy &amp; Terms
                </h3>
                <p className="text-[10px] text-[#8D867A]">
                  Coins are virtual in-app entertainment points with zero real-money cash value.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLegalModal('privacy')}
                  className="min-h-[34px] px-3 rounded-lg bg-[#09090D] border border-[#D4AF37]/30 text-[11px] font-semibold text-[#FCE7A2] hover:border-[#D4AF37] hover:bg-[#14120B] inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Privacy Policy</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLegalModal('terms')}
                  className="min-h-[34px] px-3 rounded-lg bg-[#09090D] border border-[#D4AF37]/30 text-[11px] font-semibold text-[#FCE7A2] hover:border-[#D4AF37] hover:bg-[#14120B] inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Terms of Service</span>
                </button>
                {onResetHumanCheck && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onResetHumanCheck();
                    }}
                    className="min-h-[34px] px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.1] text-[11px] font-semibold text-zinc-300 hover:text-white inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3 text-violet-400" />
                    <span>Reset Human Check</span>
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Nested Privacy Policy & Terms of Service Viewer */}
      {legalModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-legal-modal-title"
          onClick={() => setLegalModal(null)}
          className="fixed inset-0 z-[85] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[85vh] rounded-2xl bg-[#0D0D12] border border-[#D4AF37]/45 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[#D4AF37]/25 bg-gradient-to-r from-[#17130A] via-[#101016] to-[#0D0D12] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                {legalModal === 'privacy' ? (
                  <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
                ) : (
                  <FileText className="w-4 h-4 text-[#D4AF37]" />
                )}
                <div>
                  <h3
                    id="settings-legal-modal-title"
                    className="text-sm sm:text-base font-display font-bold text-[#F6F2E9]"
                  >
                    {legalModal === 'privacy'
                      ? `${BRAND_NAME} — Privacy Policy`
                      : `${BRAND_NAME} — Terms of Service`}
                  </h3>
                  <p className="text-[10px] text-[#A69F91]">
                    Effective Date: November 2026 · Virtual Entertainment Platform
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                aria-label="Close legal modal"
                className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] flex items-center justify-center text-[#E8C96D] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5 text-xs sm:text-sm text-[#D6D0C4] leading-relaxed">
              {legalModal === 'privacy' ? (
                <>
                  <p>
                    Welcome to <strong className="text-[#FCE7A2]">{BRAND_NAME}</strong>. Your privacy matters to us. This Privacy Policy explains what information we collect, how we store your Player Tracking ID and virtual Coin progress, and how third-party advertising and offerwall partners operate within the app.
                  </p>

                  <div className="space-y-1">
                    <h4 className="font-display font-bold text-[#E8C96D]">
                      1. Player Tracking ID &amp; Account Information
                    </h4>
                    <p>
                      To save your progress and credit virtual Coins accurately, {BRAND_NAME} automatically assigns a permanent <strong className="text-white">Player Tracking ID</strong> (formatted as <code className="text-[#FCE7A2]">DW-XXXXXXXX</code> or your Firebase Authentication UID if signed in). We store your chosen player display name, virtual Coin balance, episode watch progress, check-in streaks, and optional support contact details in browser local storage and Google Firebase Firestore.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <h4 className="font-display font-bold text-[#E8C96D]">
                      2. Virtual Coins &amp; Zero Real-Money Cash Value
                    </h4>
                    <p>
                      All Coins earned or tracked on {BRAND_NAME} are strictly <strong className="text-white">virtual in-app entertainment points with zero real-money cash value</strong>.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <h4 className="font-display font-bold text-[#E8C96D]">
                      3. Third-Party Ads, Offerwalls &amp; Cookies
                    </h4>
                    <p>
                      {BRAND_NAME} partners with third-party advertising networks and offerwall providers to sponsor free access to short-drama episodes and virtual Coin bonuses. Third-party partner sites operate under their own privacy policies and cookie practices.
                    </p>
                  </div>

                  <div className="space-y-2 rounded-xl bg-[#09090D] border border-[#D4AF37]/25 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-display font-bold text-[#E8C96D] text-xs sm:text-sm">
                          4. Local Storage &amp; Anonymous Analytics
                        </h4>
                        <p className="text-[11px] text-[#A69F91] mt-0.5">
                          Privacy-conscious anonymous visit IDs (no email, phone, or IP stored) and honors Do Not Track settings.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !analyticsOptOut;
                          setAnalyticsOptedOut(next);
                          setAnalyticsOptOut(next);
                          if (!next) initAnalyticsVisit(false);
                        }}
                        className={`min-h-[32px] px-3 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer transition ${
                          analyticsOptOut
                            ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                            : 'bg-white/5 border-white/15 text-white hover:border-[#D4AF37]/60'
                        }`}
                      >
                        {analyticsOptOut ? 'Analytics Opted Out' : 'Opt Out of Analytics'}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <h4 className="font-display font-bold text-[#E8C96D]">
                      5. Data Retention &amp; Contact
                    </h4>
                    <p>
                      Contact us anytime via VIP Support chat or <span className="text-[#FCE7A2]">gerinaicker04@gmail.com</span> with your Player Tracking ID (<code className="text-[#FCE7A2]">{trackingId}</code>).
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <p>
                    By accessing or using <strong className="text-[#FCE7A2]">{BRAND_NAME}</strong>, you agree to these Terms of Service.
                  </p>

                  <div className="space-y-1">
                    <h4 className="font-display font-bold text-[#E8C96D]">
                      1. Virtual Coins Only — Zero Real-Money Cash Value
                    </h4>
                    <p>
                      {BRAND_NAME} is a free-to-play short-drama streaming and entertainment tournament experience. <strong className="text-white">Coins are virtual in-app entertainment points with zero real-money cash value.</strong>
                    </p>
                  </div>

                  <div className="space-y-1">
                    <h4 className="font-display font-bold text-[#E8C96D]">
                      2. Eligibility &amp; Fair Play Rules
                    </h4>
                    <p>
                      Automated bots, scripts, VPN/proxy abuse, emulator farming, or exploiting timer mechanics are strictly prohibited and may result in Coin adjustments or tournament disqualification.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <h4 className="font-display font-bold text-[#E8C96D]">
                      3. Partner Offers &amp; Service Availability
                    </h4>
                    <p>
                      Video streams, episode catalogs, tournament schedules, and virtual Coin reward values may be updated at any time. For help, reach us via VIP Support or <span className="text-[#FCE7A2]">gerinaicker04@gmail.com</span>.
                    </p>
                  </div>
                </>
              )}
            </div>

            <div className="px-4 py-3 border-t border-white/[0.08] bg-[#09090D] flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="min-h-[36px] px-4 rounded-xl gold-gradient-bg text-[#181307] font-bold text-xs hover:brightness-105 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
