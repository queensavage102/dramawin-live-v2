import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Film,
  Hash,
  Info,
  Loader2,
  Pencil,
  Send,
  Settings,
  Upload,
  User,
  X,
} from 'lucide-react';
import { SettingsInstallAppCard } from './InstallAppWidget';
import {
  AVATAR_PRESETS,
  DEFAULT_BIO,
  LocalProfileExtras,
  loadLocalProfileExtras,
  resizeImageToAvatarDataUrl,
  saveLocalProfileExtras,
} from '../utils/profileExtras';

const SERIES_REQUEST_WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit';
const SERIES_REQUEST_ACCESS_KEY = '1cf6a6bd-bbe1-44ae-94ca-5ee93136033e';

interface MeSettingsModalProps {
  open: boolean;
  onClose: () => void;
  trackingId: string;
  playerName: string;
  onUpdatePlayerName: (newName: string) => Promise<void>;
  onProfileUpdated?: () => void;
  seriesRequestBonusClaimed?: boolean;
  onSeriesRequestReward?: () => Promise<boolean>;
}

export const MeSettingsModal: React.FC<MeSettingsModalProps> = ({
  open,
  onClose,
  trackingId,
  playerName,
  onUpdatePlayerName,
  onProfileUpdated,
  seriesRequestBonusClaimed = false,
  onSeriesRequestReward,
}) => {
  const [copiedId, setCopiedId] = useState(false);
  const [profileExtras, setProfileExtras] = useState<LocalProfileExtras>(() =>
    loadLocalProfileExtras(trackingId)
  );
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [editingField, setEditingField] = useState<'name' | 'bio' | null>(null);
  const [nameDraft, setNameDraft] = useState(playerName);
  const [bioDraft, setBioDraft] = useState(() => loadLocalProfileExtras(trackingId).bio);
  const [savingName, setSavingName] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const [photoSavedToast, setPhotoSavedToast] = useState(false);
  const [requestTitle, setRequestTitle] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [requestStatusMsg, setRequestStatusMsg] = useState<string | null>(null);

  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const photoSavedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (photoSavedTimerRef.current !== null) {
        window.clearTimeout(photoSavedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const loaded = loadLocalProfileExtras(trackingId);
    setProfileExtras(loaded);
    setBioDraft(loaded.bio);
    setNameDraft(playerName);
    setEditingField(null);
    setAvatarPickerOpen(false);
    setInlineError(null);
    setPhotoSavedToast(false);
    setRequestError(null);
    setRequestStatusMsg(null);
  }, [open, trackingId, playerName]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingField) {
          setEditingField(null);
        } else if (avatarPickerOpen) {
          setAvatarPickerOpen(false);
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
  }, [open, editingField, avatarPickerOpen, onClose]);

  if (!open) return null;

  const activePreset =
    AVATAR_PRESETS.find((p) => p.id === profileExtras.avatarPresetId) || AVATAR_PRESETS[0];

  const triggerSavedFlash = () => {
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 1800);
    onProfileUpdated?.();
  };

  const triggerPhotoSavedToast = () => {
    if (photoSavedTimerRef.current !== null) {
      window.clearTimeout(photoSavedTimerRef.current);
    }
    setPhotoSavedToast(true);
    photoSavedTimerRef.current = window.setTimeout(() => {
      setPhotoSavedToast(false);
      photoSavedTimerRef.current = null;
    }, 3000);
  };

  const handleSelectAvatarPreset = (presetId: string) => {
    const next: LocalProfileExtras = {
      ...profileExtras,
      avatarPresetId: presetId,
      customAvatarDataUrl: null,
    };
    setProfileExtras(next);
    saveLocalProfileExtras(trackingId, next);
    setAvatarPickerOpen(false);
    triggerSavedFlash();
    triggerPhotoSavedToast();
  };

  const handleCustomAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setInlineError('Please select a valid image file (PNG, JPG, or WebP).');
      return;
    }
    try {
      setInlineError(null);
      const dataUrl = await resizeImageToAvatarDataUrl(file);
      const next: LocalProfileExtras = {
        ...profileExtras,
        customAvatarDataUrl: dataUrl,
      };
      setProfileExtras(next);
      saveLocalProfileExtras(trackingId, next);
      setAvatarPickerOpen(false);
      triggerSavedFlash();
      triggerPhotoSavedToast();
    } catch {
      setInlineError('Could not load that image. Please try another photo.');
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameDraft.trim().slice(0, 24);
    if (cleaned.length < 2) {
      setInlineError('Display name must be at least 2 characters.');
      return;
    }
    setInlineError(null);
    setSavingName(true);
    try {
      await onUpdatePlayerName(cleaned);
      setEditingField(null);
      triggerSavedFlash();
    } catch (err) {
      setInlineError(err instanceof Error ? err.message : 'Could not update display name.');
    } finally {
      setSavingName(false);
    }
  };

  const handleSaveBio = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = bioDraft.trim().slice(0, 80) || DEFAULT_BIO;
    const next: LocalProfileExtras = {
      ...profileExtras,
      bio: cleaned,
    };
    setProfileExtras(next);
    setBioDraft(cleaned);
    saveLocalProfileExtras(trackingId, next);
    setEditingField(null);
    setInlineError(null);
    triggerSavedFlash();
  };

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
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 w-full min-h-screen overflow-y-auto bg-[#12060A] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
    >
      <input
        ref={avatarFileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleCustomAvatarFile(e)}
        className="sr-only"
      />

      {/* Sticky Top Header */}
      <header className="sticky top-0 z-20 px-4 sm:px-6 py-3.5 border-b border-[#5C1D2E]/50 bg-[#1A080E]/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#2E0D17] border border-[#5C1D2E]/50 flex items-center justify-center text-[#FDA4AF] shrink-0">
            <Settings className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2
              id="settings-modal-title"
              className="text-base font-display font-bold text-white leading-tight truncate"
            >
              Settings &amp; Account
            </h2>
            <p className="text-[11px] text-zinc-400 truncate">
              Edit profile, Tracking ID &amp; install app
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {savedFlash && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-950/90 border border-emerald-400/50 text-[10px] font-bold text-emerald-200">
              <Check className="w-3 h-3" />
              <span>Saved</span>
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="min-h-[38px] px-3.5 rounded-xl bg-[#2E0D17] hover:bg-[#3A111D] border border-[#5C1D2E]/50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
        </div>
      </header>

      {/* Full-screen Scrollable Settings Body */}
      <div className="w-full max-w-2xl mx-auto px-4 py-5 pb-10 space-y-4">
        {/* 1. Profile Editor & Player Tracking ID */}
        <section
          aria-label="Profile Editor"
          className="rounded-2xl overflow-hidden border border-[#5C1D2E]/50 bg-[#240A12] shadow-xl shadow-black/40"
        >
          {/* Centered Circular Avatar with Floating Camera Button */}
          <div className="pt-6 pb-5 px-4 bg-gradient-to-b from-[#2E0D17] via-[#240A12] to-[#240A12] flex flex-col items-center gap-2.5">
            <div className="relative">
              <button
                type="button"
                onClick={() => setAvatarPickerOpen((prev) => !prev)}
                aria-label="Change profile avatar"
                className={`w-24 h-24 rounded-full ring-2 ring-[#E11D48]/60 shadow-[0_8px_28px_rgba(225,29,72,0.35)] overflow-hidden flex items-center justify-center cursor-pointer transition active:scale-95 bg-gradient-to-br ${activePreset.gradient}`}
              >
                {profileExtras.customAvatarDataUrl ? (
                  <img
                    src={profileExtras.customAvatarDataUrl}
                    alt={`${playerName} avatar`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-4xl select-none" aria-hidden="true">
                    {activePreset.emoji}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setAvatarPickerOpen((prev) => !prev)}
                aria-label="Upload or choose profile photo"
                className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-gradient-to-r from-[#E11D48] to-[#FF6B00] border-2 border-[#240A12] text-white flex items-center justify-center shadow-lg cursor-pointer hover:brightness-110 active:scale-95 transition"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-zinc-400">
              Tap the camera icon to choose an avatar or upload a photo
            </p>
            {photoSavedToast && (
              <div
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950/95 border border-emerald-400/60 text-xs font-bold text-emerald-200 shadow-lg shadow-emerald-950/50"
              >
                <span>✓ Profile photo saved</span>
              </div>
            )}
          </div>

          {/* Inline Avatar Picker Grid + Upload */}
          {avatarPickerOpen && (
            <div className="mx-3 mb-3 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#FDA4AF]">
                  Choose Avatar or Upload Photo
                </span>
                <button
                  type="button"
                  onClick={() => setAvatarPickerOpen(false)}
                  aria-label="Close avatar picker"
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                {AVATAR_PRESETS.map((preset) => {
                  const isSelected =
                    !profileExtras.customAvatarDataUrl &&
                    profileExtras.avatarPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectAvatarPreset(preset.id)}
                      title={preset.label}
                      className={`h-10 rounded-xl bg-gradient-to-br ${preset.gradient} flex items-center justify-center text-lg cursor-pointer transition active:scale-95 ${
                        isSelected
                          ? 'ring-2 ring-white ring-offset-1 ring-offset-[#0D0B0E]'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                    >
                      <span aria-hidden="true">{preset.emoji}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => avatarFileInputRef.current?.click()}
                className="h-9 px-3.5 rounded-lg bg-gradient-to-r from-[#E11D48] to-[#FF6B00] hover:brightness-110 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Photo</span>
              </button>
            </div>
          )}

          {inlineError && (
            <div className="mx-3 mb-2 rounded-lg bg-rose-950/60 border border-rose-500/45 px-3 py-1.5 text-[11px] font-medium text-rose-200">
              {inlineError}
            </div>
          )}

          {/* Rows: Name, About/Bio, Player Tracking ID */}
          <div className="divide-y divide-[#5C1D2E]/40 border-t border-[#5C1D2E]/40">
            {/* Name Row */}
            <div className="px-4 py-3 flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-[#2E0D17] border border-[#5C1D2E]/50 flex items-center justify-center text-[#FDA4AF] shrink-0 mt-0.5">
                <User className="w-4 h-4" />
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-zinc-400">Name</p>
                {editingField === 'name' ? (
                  <form onSubmit={(e) => void handleSaveName(e)} className="mt-1 space-y-2">
                    <input
                      type="text"
                      autoFocus
                      maxLength={24}
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      placeholder="Your Display Name"
                      className="w-full h-9 px-3 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 focus:border-[#E11D48] text-sm text-white focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={savingName}
                        className="h-8 px-3.5 rounded-lg bg-[#E11D48] hover:brightness-110 text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        {savingName ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Check className="w-3 h-3" />
                        )}
                        <span>{savingName ? 'Saving...' : 'Save'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingField(null);
                          setNameDraft(playerName);
                          setInlineError(null);
                        }}
                        className="h-8 px-3 rounded-lg bg-[#2E0D17] hover:bg-[#3A111D] text-xs font-semibold text-zinc-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(playerName);
                      setEditingField('name');
                      setInlineError(null);
                    }}
                    className="w-full text-left flex items-center justify-between gap-2 group cursor-pointer"
                  >
                    <span className="text-sm font-bold text-white truncate">
                      {playerName}
                    </span>
                    <Pencil className="w-3.5 h-3.5 text-[#FDA4AF] opacity-80 group-hover:opacity-100 shrink-0" />
                  </button>
                )}
              </div>
            </div>

            {/* About / Bio Row */}
            <div className="px-4 py-3 flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-[#2E0D17] border border-[#5C1D2E]/50 flex items-center justify-center text-[#FDA4AF] shrink-0 mt-0.5">
                <Info className="w-4 h-4" />
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-zinc-400">About</p>
                {editingField === 'bio' ? (
                  <form onSubmit={handleSaveBio} className="mt-1 space-y-2">
                    <input
                      type="text"
                      autoFocus
                      maxLength={80}
                      value={bioDraft}
                      onChange={(e) => setBioDraft(e.target.value)}
                      placeholder={DEFAULT_BIO}
                      className="w-full h-9 px-3 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 focus:border-[#E11D48] text-sm text-white focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        className="h-8 px-3.5 rounded-lg bg-[#E11D48] hover:brightness-110 text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        <span>Save</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingField(null);
                          setBioDraft(profileExtras.bio);
                        }}
                        className="h-8 px-3 rounded-lg bg-[#2E0D17] hover:bg-[#3A111D] text-xs font-semibold text-zinc-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setBioDraft(profileExtras.bio);
                      setEditingField('bio');
                    }}
                    className="w-full text-left flex items-center justify-between gap-2 group cursor-pointer"
                  >
                    <span className="text-sm text-zinc-200 truncate">
                      {profileExtras.bio}
                    </span>
                    <Pencil className="w-3.5 h-3.5 text-[#FDA4AF] opacity-80 group-hover:opacity-100 shrink-0" />
                  </button>
                )}
              </div>
            </div>

            {/* Player Tracking ID Row (Read-Only + Copy ID) */}
            <div className="px-4 py-3 flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-[#2E0D17] border border-[#5C1D2E]/50 flex items-center justify-center text-[#FDA4AF] shrink-0">
                <Hash className="w-4 h-4" />
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-zinc-400">Player Tracking ID</p>
                <p className="font-mono-num text-sm font-bold text-[#FDA4AF] truncate select-all">
                  {trackingId}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void handleCopyTrackingId()}
                className="min-h-[34px] px-3 rounded-xl bg-[#E11D48] hover:brightness-110 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition active:scale-95"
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
          </div>
        </section>

        {/* 2. Request a Series / Movie (+250 Coins) */}
        {onSeriesRequestReward && (
          <section
            aria-labelledby="settings-request-series-heading"
            className="rounded-2xl p-4 border border-[#5C1D2E]/50 bg-gradient-to-br from-[#2E0D17] via-[#240A12] to-[#1C070E] space-y-2.5 shadow-xl shadow-black/40"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#E11D48]/15 border border-[#5C1D2E]/50 text-[#FDA4AF] flex items-center justify-center shrink-0">
                  <Film className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="settings-request-series-heading"
                    className="text-xs sm:text-sm font-display font-bold text-white leading-tight"
                  >
                    Request a Series / Movie
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Tell us what show to add next
                  </p>
                </div>
              </div>

              {seriesRequestBonusClaimed ? (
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

        {/* 3. Get the DramaWin App (iOS & Android Install Widget) */}
        <SettingsInstallAppCard />
      </div>
    </div>
  );
};
