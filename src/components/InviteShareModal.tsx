import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Loader2,
  MessageCircle,
  Share2,
  Users,
  X,
} from 'lucide-react';
import {
  REFERRAL_REWARD_COINS,
  buildPersonalInviteLink,
} from '../constants';

const TIKTOK_PROFILE_URL = 'https://tiktok.com/@faceless_creator_sa';

interface InviteShareModalProps {
  open: boolean;
  onClose: () => void;
  referralUserId?: string;
  referralsJoinedCount?: number;
  isFirstShareDone?: boolean;
  isTiktokDone?: boolean;
  onInviteLinkCopied: (url: string) => Promise<void> | void;
  onWhatsappShared: () => Promise<void> | void;
  onFollowTiktok: () => Promise<void> | void;
}

export const InviteShareModal: React.FC<InviteShareModalProps> = ({
  open,
  onClose,
  referralUserId = '',
  referralsJoinedCount = 0,
  isFirstShareDone = false,
  isTiktokDone = false,
  onInviteLinkCopied,
  onWhatsappShared,
  onFollowTiktok,
}) => {
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [claimingTiktok, setClaimingTiktok] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const personalInviteLink = buildPersonalInviteLink(referralUserId);
  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(
    `Watch free short dramas & earn Coins on DramaWin! Join with my invite link: ${personalInviteLink}`
  )}`;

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

  const handleCopyInviteLink = async () => {
    try {
      await copyTextToClipboard(personalInviteLink);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
      await onInviteLinkCopied(personalInviteLink);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  const handleFollowTiktokClick = () => {
    if (isTiktokDone || claimingTiktok) return;
    setClaimingTiktok(true);
    void Promise.resolve(onFollowTiktok()).finally(() => {
      setClaimingTiktok(false);
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Invite and Share"
      className="fixed inset-0 z-50 w-full min-h-screen overflow-y-auto bg-[#12060A] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
    >
      <header className="sticky top-0 z-20 px-4 sm:px-6 py-3.5 border-b border-[#5C1D2E]/50 bg-[#1A080E]/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#E11D48] to-[#FF6B00] text-white flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-display font-bold text-white leading-tight truncate">
              Invite &amp; Share
            </h2>
            <p className="text-[11px] text-[#FDA4AF]/80 truncate">
              Earn +{REFERRAL_REWARD_COINS.toLocaleString()} coins for every friend who joins
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Invite and Share"
          className="min-h-[38px] px-3.5 rounded-xl bg-[#2E0D17] hover:bg-[#3A111D] border border-[#5C1D2E]/50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition"
        >
          <X className="w-4 h-4" />
          <span>Close</span>
        </button>
      </header>

      <div className="flex-1 w-full max-w-xl mx-auto px-4 py-5 pb-10 space-y-4">
        {/* Friends Joined Summary */}
        <section className="rounded-2xl bg-gradient-to-br from-[#2E0D17] to-[#240A12] border border-[#5C1D2E]/50 p-4 flex items-center justify-between gap-3 shadow-lg shadow-black/40">
          <div>
            <p className="text-[11px] uppercase tracking-wider font-semibold text-[#FDA4AF]/80">
              Referral Progress
            </p>
            <h3 className="text-base font-display font-bold text-white mt-0.5">
              +{REFERRAL_REWARD_COINS.toLocaleString()} Coins / Friend
            </h3>
          </div>
          <div className="rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 px-3.5 py-2 text-center shrink-0">
            <div className="font-mono-num text-lg font-extrabold text-white leading-none">
              {referralsJoinedCount}
            </div>
            <div className="text-[10px] font-semibold text-[#FDA4AF]/80 mt-1 whitespace-nowrap">
              Friends Joined
            </div>
          </div>
        </section>

        {/* Personal Referral Link Card (Copy +300 neatly beside URL input, never overlapping) */}
        <section className="rounded-2xl bg-[#240A12] border border-[#5C1D2E]/50 p-4 space-y-3 shadow-lg shadow-black/40">
          <div>
            <h3 className="text-sm font-display font-bold text-white">
              Your Invite Link
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Share your link to earn bonus coins when friends join.
            </p>
          </div>

          <div className="flex items-stretch gap-2">
            <input
              type="text"
              readOnly
              value={personalInviteLink}
              aria-label="Personal referral link"
              onClick={(e) => e.currentTarget.select()}
              className="flex-1 min-w-0 min-h-[42px] rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 focus:border-[#E11D48] px-3 text-xs font-mono-num text-zinc-100 truncate focus:outline-none select-all"
            />
            <button
              type="button"
              onClick={() => void handleCopyInviteLink()}
              aria-label="Copy referral link"
              className="shrink-0 min-h-[42px] px-3.5 rounded-xl bg-[#E11D48] hover:brightness-110 active:scale-[0.98] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              {copiedInvite ? (
                <Check className="w-3.5 h-3.5 text-emerald-200" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedInvite ? 'Copied' : isFirstShareDone ? 'Copy' : 'Copy +300'}</span>
            </button>
          </div>
        </section>

        {/* Social Share Actions */}
        <section className="rounded-2xl bg-[#240A12] border border-[#5C1D2E]/50 p-4 space-y-3 shadow-lg shadow-black/40">
          <h3 className="text-sm font-display font-bold text-white">
            Quick Share &amp; Follow
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href={whatsappShareHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                void onWhatsappShared();
              }}
              className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                isFirstShareDone
                  ? 'bg-[#2E0D17] border border-emerald-500/40 text-emerald-300 hover:border-emerald-400/70'
                  : 'bg-[#E11D48] hover:brightness-110 active:scale-[0.98] text-white shadow-md shadow-[#E11D48]/25'
              }`}
            >
              {isFirstShareDone ? (
                <Check className="w-4 h-4 shrink-0 text-emerald-300" />
              ) : (
                <MessageCircle className="w-4 h-4 shrink-0" />
              )}
              <span>WhatsApp (+300)</span>
            </a>

            <a
              href={TIKTOK_PROFILE_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleFollowTiktokClick}
              className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                isTiktokDone
                  ? 'bg-[#0D0B0E] border border-emerald-500/40 text-emerald-300 hover:border-emerald-400/70'
                  : 'bg-[#2E0D17] border border-[#5C1D2E]/50 hover:border-[#E11D48] text-white active:scale-[0.98]'
              }`}
            >
              {claimingTiktok ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : isTiktokDone ? (
                <Check className="w-4 h-4 shrink-0" />
              ) : (
                <Share2 className="w-4 h-4 shrink-0 text-[#FDA4AF]" />
              )}
              <span>{claimingTiktok ? 'Crediting...' : isTiktokDone ? 'TikTok Claimed' : 'TikTok (+500)'}</span>
            </a>
          </div>
        </section>
      </div>
    </div>
  );
};
