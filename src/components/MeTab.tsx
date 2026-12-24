import React, { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  Camera,
  Check,
  Coins,
  Copy,
  Edit3,
  Flame,
  Loader2,
  Settings,
  ShieldAlert,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import { getEpisodeSeriesId } from '../constants';
import {
  CoinTransaction,
  DramaEpisode,
  LeaderboardPlayer,
  PlayerPrivate,
} from '../types';
import { LeaderboardTab } from './LeaderboardTab';

interface MeTabProps {
  player: LeaderboardPlayer;
  privateState: PlayerPrivate;
  trackingId: string;
  episodes: DramaEpisode[];
  myListSeriesIds: string[];
  qualificationThreshold: number;
  poolPrizeZar: number;
  players?: LeaderboardPlayer[];
  rolloverAmountZar?: number;
  lastPoolWinnerSummary?: string;
  qualifiedCount?: number;
  streakActivityDates?: string[];
  transactions?: CoinTransaction[];
  isHumanVerified?: boolean;
  onSundayZeroTick?: () => void;
  onUpdatePlayerName: (newName: string) => Promise<void>;
  onToggleMyList: (seriesId: string, seriesName: string) => void;
  onGoToHome: () => void;
  onOpenCoinStore?: () => void;
  onOpenSettings?: () => void;
  onRequestHumanVerification?: () => void;
}

const TARGET_TOURNAMENT_COINS = 500000;
const PROFILE_STORAGE_PREFIX = 'dramawin_profile_card_v1_';

interface LocalProfileExtras {
  bio: string;
  avatarPresetId: string;
  customAvatarDataUrl: string | null;
}

interface AvatarPreset {
  id: string;
  emoji: string;
  label: string;
  gradient: string;
}

const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'crown', emoji: '👑', label: 'VIP Crown', gradient: 'from-amber-400 via-yellow-500 to-orange-600' },
  { id: 'clapper', emoji: '🎬', label: 'Cinema', gradient: 'from-violet-600 via-purple-600 to-indigo-700' },
  { id: 'fire', emoji: '🔥', label: 'Hot Streak', gradient: 'from-orange-500 via-red-500 to-pink-600' },
  { id: 'star', emoji: '🌟', label: 'Rising Star', gradient: 'from-cyan-400 via-blue-500 to-indigo-600' },
  { id: 'popcorn', emoji: '🍿', label: 'Watch Party', gradient: 'from-fuchsia-500 via-pink-500 to-rose-600' },
  { id: 'gem', emoji: '💎', label: 'Diamond', gradient: 'from-emerald-400 via-teal-500 to-cyan-600' },
  { id: 'mask', emoji: '🎭', label: 'Drama Fan', gradient: 'from-rose-500 via-purple-600 to-indigo-700' },
  { id: 'bolt', emoji: '⚡', label: 'Legend', gradient: 'from-yellow-300 via-amber-500 to-rose-500' },
];

function loadLocalProfileExtras(trackingId: string): LocalProfileExtras {
  const defaults: LocalProfileExtras = {
    bio: 'Drama lover · Watching live on DramaWin',
    avatarPresetId: 'crown',
    customAvatarDataUrl: null,
  };
  if (typeof window === 'undefined' || !trackingId) return defaults;
  try {
    const raw = window.localStorage.getItem(`${PROFILE_STORAGE_PREFIX}${trackingId}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<LocalProfileExtras>;
    return {
      bio: typeof parsed.bio === 'string' && parsed.bio.trim() ? parsed.bio : defaults.bio,
      avatarPresetId:
        typeof parsed.avatarPresetId === 'string' &&
        AVATAR_PRESETS.some((p) => p.id === parsed.avatarPresetId)
          ? parsed.avatarPresetId
          : defaults.avatarPresetId,
      customAvatarDataUrl:
        typeof parsed.customAvatarDataUrl === 'string' &&
        parsed.customAvatarDataUrl.startsWith('data:image/')
          ? parsed.customAvatarDataUrl
          : null,
    };
  } catch {
    return defaults;
  }
}

function saveLocalProfileExtras(trackingId: string, extras: LocalProfileExtras): void {
  if (typeof window === 'undefined' || !trackingId) return;
  try {
    window.localStorage.setItem(`${PROFILE_STORAGE_PREFIX}${trackingId}`, JSON.stringify(extras));
  } catch {
    // Ignore storage quota errors
  }
}

function resizeImageToAvatarDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const size = 192;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas not available.'));
          return;
        }
        const scale = Math.max(size / img.width, size / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const MeTab: React.FC<MeTabProps> = ({
  player,
  privateState,
  trackingId,
  episodes,
  myListSeriesIds,
  qualificationThreshold,
  poolPrizeZar,
  players = [],
  rolloverAmountZar = 0,
  lastPoolWinnerSummary = '',
  qualifiedCount = 0,
  streakActivityDates = [],
  transactions = [],
  isHumanVerified = false,
  onSundayZeroTick,
  onUpdatePlayerName,
  onToggleMyList,
  onGoToHome,
  onOpenCoinStore,
  onOpenSettings,
  onRequestHumanVerification,
}) => {
  const [copiedId, setCopiedId] = useState(false);
  const [profileExtras, setProfileExtras] = useState<LocalProfileExtras>(() =>
    loadLocalProfileExtras(trackingId)
  );
  const [profileEditing, setProfileEditing] = useState(false);
  const [profileNameDraft, setProfileNameDraft] = useState(player.username);
  const [profileBioDraft, setProfileBioDraft] = useState(() => loadLocalProfileExtras(trackingId).bio);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSavedFlash, setProfileSavedFlash] = useState(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [avatarUploadError, setAvatarUploadError] = useState<string | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setProfileNameDraft(player.username);
  }, [player.username]);

  useEffect(() => {
    const loaded = loadLocalProfileExtras(trackingId);
    setProfileExtras(loaded);
    setProfileBioDraft(loaded.bio);
  }, [trackingId]);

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
      // Fallback ignored if clipboard blocked
    }
  };

  const activePreset =
    AVATAR_PRESETS.find((p) => p.id === profileExtras.avatarPresetId) || AVATAR_PRESETS[0];

  const handleSelectAvatarPreset = (presetId: string) => {
    setAvatarUploadError(null);
    const updated: LocalProfileExtras = {
      ...profileExtras,
      avatarPresetId: presetId,
      customAvatarDataUrl: null,
    };
    setProfileExtras(updated);
    saveLocalProfileExtras(trackingId, updated);
    setAvatarPickerOpen(false);
  };

  const handleCustomAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarUploadError(null);
    if (!file.type.startsWith('image/')) {
      setAvatarUploadError('Please pick a valid image file (JPG, PNG, or WebP).');
      return;
    }
    try {
      const dataUrl = await resizeImageToAvatarDataUrl(file);
      const updated: LocalProfileExtras = {
        ...profileExtras,
        customAvatarDataUrl: dataUrl,
      };
      setProfileExtras(updated);
      saveLocalProfileExtras(trackingId, updated);
      setAvatarPickerOpen(false);
    } catch (err) {
      setAvatarUploadError(err instanceof Error ? err.message : 'Unable to upload avatar.');
    }
  };

  const handleSaveProfileCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    const cleanedName = profileNameDraft.trim();
    if (cleanedName.length < 2) {
      setProfileError('Display name must be at least 2 characters.');
      return;
    }
    const cleanedBio =
      profileBioDraft.trim().slice(0, 90) || 'Drama lover · Watching live on DramaWin';
    setProfileSaving(true);
    try {
      if (cleanedName !== player.username) {
        await onUpdatePlayerName(cleanedName);
      }
      const updated: LocalProfileExtras = {
        ...profileExtras,
        bio: cleanedBio,
      };
      setProfileExtras(updated);
      setProfileBioDraft(cleanedBio);
      saveLocalProfileExtras(trackingId, updated);
      setProfileEditing(false);
      setProfileSavedFlash(true);
      window.setTimeout(() => setProfileSavedFlash(false), 2200);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const safeTarget = Math.max(
    TARGET_TOURNAMENT_COINS,
    qualificationThreshold || TARGET_TOURNAMENT_COINS
  );
  const exactPct = Math.min(100, Math.max(0, (player.weeklyCoins / safeTarget) * 100));
  const formattedPct =
    exactPct === 0
      ? '0%'
      : exactPct < 0.1
        ? `${exactPct.toFixed(3)}%`
        : exactPct < 10
          ? `${exactPct.toFixed(2)}%`
          : `${exactPct.toFixed(1)}%`;

  const streakDaysCount = privateState.claimedDays?.length || player.streakCount || 0;

  return (
    <div className="space-y-3 pt-1">
      <input
        ref={avatarFileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleCustomAvatarFile(e)}
        className="sr-only"
      />
      {/* Compact WhatsApp / TikTok-Style Profile Card */}
      <section
        aria-label="Player Profile Card"
        className="rounded-2xl overflow-hidden border border-[#D4AF37]/30 bg-[#0E0E14] shadow-[0_10px_28px_-18px_rgba(212,175,55,0.45)]"
      >
        {/* Slim Cover Banner with Gear Icon (Settings) & Edit Trigger */}
        <div className="relative h-14 sm:h-16 bg-gradient-to-r from-[#22143B] via-[#2C1A0B] to-[#112438] overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_30%,rgba(251,191,36,0.22),transparent_55%),radial-gradient(circle_at_80%_70%,rgba(168,85,247,0.25),transparent_55%)]" />
          <div className="absolute top-2 right-12 flex items-center gap-1.5">
            {profileSavedFlash && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950/90 border border-emerald-400/50 text-[10px] font-bold text-emerald-200">
                <Check className="w-2.5 h-2.5" />
                <span>Saved</span>
              </span>
            )}
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Open Settings"
                title="Settings & Account"
                className="w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/20 text-zinc-100 hover:text-amber-300 flex items-center justify-center cursor-pointer transition"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Compact Profile Body */}
        <div className="px-3.5 pb-3 -mt-8 relative space-y-2">
          {/* Avatar + Existing ID Copy Row */}
          <div className="flex items-end justify-between gap-2">
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setAvatarPickerOpen((prev) => !prev)}
                aria-label="Change profile avatar"
                title="Change avatar or upload photo"
                className={`relative w-16 h-16 rounded-full ring-[3px] ring-[#0E0E14] shadow-lg overflow-hidden flex items-center justify-center cursor-pointer transition active:scale-95 bg-gradient-to-br ${activePreset.gradient}`}
              >
                {profileExtras.customAvatarDataUrl ? (
                  <img
                    src={profileExtras.customAvatarDataUrl}
                    alt={`${player.username} avatar`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-2xl select-none" aria-hidden="true">
                    {activePreset.emoji}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setAvatarPickerOpen((prev) => !prev)}
                aria-label="Open avatar selector"
                className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 border-2 border-[#0E0E14] text-zinc-950 flex items-center justify-center shadow cursor-pointer hover:brightness-105 transition"
              >
                <Camera className="w-3 h-3" />
              </button>
            </div>

            {/* Compact Tracker ID Copy Pill */}
            <button
              type="button"
              onClick={() => void handleCopyTrackingId()}
              aria-label="Copy existing tracker ID"
              className="mb-0.5 h-7 max-w-[65%] px-2.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-amber-400/25 text-[10.5px] font-mono-num text-[#FCE7A2] inline-flex items-center gap-1 cursor-pointer transition"
            >
              <span className="text-[9.5px] uppercase tracking-wider text-zinc-400 shrink-0">
                ID:
              </span>
              <span className="truncate font-bold">{trackingId}</span>
              {copiedId ? (
                <Check className="w-3 h-3 text-emerald-400 shrink-0" />
              ) : (
                <Copy className="w-3 h-3 text-amber-300 shrink-0" />
              )}
            </button>
          </div>

          {/* Avatar Picker Panel */}
          {avatarPickerOpen && (
            <div className="rounded-xl bg-[#08080C] border border-amber-400/30 p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200">
                  Choose Avatar or Upload Photo
                </span>
                <button
                  type="button"
                  onClick={() => setAvatarPickerOpen(false)}
                  aria-label="Close avatar picker"
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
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
                      aria-label={`Select ${preset.label} avatar`}
                      className={`h-9 rounded-lg bg-gradient-to-br ${preset.gradient} flex items-center justify-center text-lg cursor-pointer transition active:scale-95 ${
                        isSelected
                          ? 'ring-2 ring-amber-200 scale-[1.03]'
                          : 'opacity-85 hover:opacity-100'
                      }`}
                    >
                      {preset.emoji}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => avatarFileInputRef.current?.click()}
                  className="h-8 px-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-[11px] font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Upload className="w-3 h-3 text-cyan-300" />
                  <span>Upload Photo</span>
                </button>
                {avatarUploadError && (
                  <p className="text-[10.5px] text-rose-400">{avatarUploadError}</p>
                )}
              </div>
            </div>
          )}

          {/* Display Name + Edit Profile Button + Human Verification Badge + Bio */}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h1 className="text-base sm:text-lg font-extrabold text-white tracking-tight truncate max-w-full">
                {player.username}
              </h1>
              <button
                type="button"
                onClick={() => {
                  setProfileError(null);
                  setAvatarUploadError(null);
                  setProfileNameDraft(player.username);
                  setProfileBioDraft(profileExtras.bio);
                  setProfileEditing(true);
                }}
                aria-label="Edit Profile"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 text-[10px] font-bold text-amber-200 shrink-0 cursor-pointer transition active:scale-95"
              >
                <Edit3 className="w-2.5 h-2.5 text-amber-300" />
                <span>Edit Profile</span>
              </button>
              {isHumanVerified ? (
                <span
                  title="Human Verified"
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-[9.5px] font-bold text-emerald-300 shrink-0"
                >
                  <BadgeCheck className="w-3 h-3 text-emerald-400" />
                  <span>Verified</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={onRequestHumanVerification}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/45 text-[9.5px] font-bold text-amber-200 shrink-0 cursor-pointer transition"
                >
                  <ShieldAlert className="w-3 h-3 text-amber-300" />
                  <span>Verify Human</span>
                </button>
              )}
            </div>
            <p className="text-[11.5px] text-zinc-300 leading-snug truncate">
              {profileExtras.bio}
            </p>
          </div>
        </div>
      </section>

      {/* Compact 3-Column Personal Stats Row */}
      <section className="grid grid-cols-3 gap-2">
        <div className="obsidian-card rounded-xl p-2.5 sm:p-3 space-y-0.5 border border-white/[0.08]">
          <div className="flex items-center justify-between text-[10px] text-[#A69F91]">
            <span className="truncate">Wallet</span>
            <Coins className="w-3 h-3 text-[#D4AF37] shrink-0" />
          </div>
          <div className="font-mono-num text-base sm:text-lg font-bold gold-gradient-text leading-tight">
            {player.coins.toLocaleString()}
          </div>
          {onOpenCoinStore ? (
            <button
              type="button"
              onClick={onOpenCoinStore}
              className="mt-0.5 text-[10px] font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
            >
              + Add Coins
            </button>
          ) : (
            <p className="text-[10px] text-[#8D867A] truncate">Coins</p>
          )}
        </div>

        <div className="obsidian-card rounded-xl p-2.5 sm:p-3 space-y-0.5 border border-white/[0.08]">
          <div className="flex items-center justify-between text-[10px] text-[#A69F91]">
            <span className="truncate">Weekly</span>
            <Trophy className="w-3 h-3 text-[#E8C96D] shrink-0" />
          </div>
          <div className="font-mono-num text-base sm:text-lg font-bold text-[#F6F2E9] leading-tight">
            {player.weeklyCoins.toLocaleString()}
          </div>
          <p className="text-[10px] text-[#8D867A] truncate">
            Pool {(poolPrizeZar >= 1000 ? poolPrizeZar : poolPrizeZar * 1000).toLocaleString()}
          </p>
        </div>

        <div className="obsidian-card rounded-xl p-2.5 sm:p-3 space-y-0.5 border border-white/[0.08]">
          <div className="flex items-center justify-between text-[10px] text-[#A69F91]">
            <span className="truncate">Streak</span>
            <Flame className="w-3 h-3 text-[#D4AF37] shrink-0" />
          </div>
          <div className="font-mono-num text-base sm:text-lg font-bold text-[#F6F2E9] leading-tight">
            {streakDaysCount}/7
          </div>
          <p className="text-[10px] text-[#8D867A] truncate">This week</p>
        </div>
      </section>

      {/* Compact Sunday Target Progress Bar */}
      <section className="obsidian-card rounded-xl px-3 py-2.5 space-y-1.5 border border-[#D4AF37]/25">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-[#E8C96D] truncate">
            500K Tournament Target
          </span>
          <span className="font-mono-num font-bold text-[#FCE7A2] shrink-0">
            {player.weeklyCoins.toLocaleString()} / {safeTarget.toLocaleString()} ({formattedPct})
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={Math.min(safeTarget, player.weeklyCoins)}
          aria-valuemin={0}
          aria-valuemax={safeTarget}
          className="h-2 w-full rounded-full bg-[#09090D] border border-white/[0.08] overflow-hidden"
        >
          <div
            className="h-full gold-gradient-bg rounded-full transition-all duration-500 ease-out"
            style={{ width: `${exactPct}%` }}
          />
        </div>
      </section>

      {/* Compact Saved Series Row (Only expands when user has bookmarks) */}
      <section className="obsidian-card rounded-xl px-3 py-2.5 space-y-2 border border-white/[0.08]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Bookmark className="w-3.5 h-3.5 text-amber-400" />
            <h2 className="text-xs font-bold text-[#F6F2E9]">
              Saved Series ({myListSeriesIds.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onGoToHome}
            className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 cursor-pointer"
          >
            Browse
          </button>
        </div>

        {myListSeriesIds.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {myListSeriesIds.map((sId) => {
              const matchedEp = episodes.find((ep) => getEpisodeSeriesId(ep) === sId);
              const label = matchedEp?.series || sId.replace(/^series-/, '').replace(/-/g, ' ');
              return (
                <div
                  key={sId}
                  className="rounded-lg bg-[#09090b] border border-white/[0.08] px-3 py-1.5 flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={onGoToHome}
                    className="text-xs font-semibold text-white hover:text-amber-300 truncate text-left cursor-pointer"
                  >
                    {label}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleMyList(sId, label)}
                    className="text-[10.5px] font-medium text-zinc-400 hover:text-red-300 shrink-0 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Live Weekly Leaderboard */}
      <LeaderboardTab
        players={players}
        currentUserId={player.uid}
        poolPrizeZar={poolPrizeZar}
        rolloverAmountZar={rolloverAmountZar}
        lastPoolWinnerSummary={lastPoolWinnerSummary}
        qualifiedCount={qualifiedCount}
        qualificationThreshold={qualificationThreshold}
        streakActivityDates={streakActivityDates}
        transactions={transactions}
        onSundayZeroTick={onSundayZeroTick}
      />

      {/* Clean Edit Profile Modal (Display Name + Avatar + Bio/Status) */}
      {profileEditing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-modal-title"
          onClick={() => setProfileEditing(false)}
          className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#111118] border border-amber-400/35 shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2">
              <h2
                id="edit-profile-modal-title"
                className="text-sm sm:text-base font-bold text-white"
              >
                Edit Profile
              </h2>
              <button
                type="button"
                onClick={() => setProfileEditing(false)}
                aria-label="Close Edit Profile"
                className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveProfileCard(e)} className="p-4 space-y-3.5">
              {/* Avatar Preview + Upload Photo */}
              <div className="flex items-center gap-3">
                <div
                  className={`w-16 h-16 rounded-full ring-2 ring-amber-400/50 overflow-hidden flex items-center justify-center shrink-0 bg-gradient-to-br ${activePreset.gradient}`}
                >
                  {profileExtras.customAvatarDataUrl ? (
                    <img
                      src={profileExtras.customAvatarDataUrl}
                      alt={`${player.username} avatar`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-2xl select-none" aria-hidden="true">
                      {activePreset.emoji}
                    </span>
                  )}
                </div>
                <div className="space-y-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => avatarFileInputRef.current?.click()}
                    className="h-8 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Upload className="w-3.5 h-3.5 text-cyan-300" />
                    <span>Upload Photo</span>
                  </button>
                  <p className="text-[10.5px] text-zinc-400">
                    Or pick an avatar icon below
                  </p>
                  {avatarUploadError && (
                    <p className="text-[10.5px] text-rose-400">{avatarUploadError}</p>
                  )}
                </div>
              </div>

              {/* Avatar Preset Grid */}
              <div className="grid grid-cols-4 gap-2">
                {AVATAR_PRESETS.map((preset) => {
                  const isSelected =
                    !profileExtras.customAvatarDataUrl &&
                    profileExtras.avatarPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setAvatarUploadError(null);
                        const updated: LocalProfileExtras = {
                          ...profileExtras,
                          avatarPresetId: preset.id,
                          customAvatarDataUrl: null,
                        };
                        setProfileExtras(updated);
                        saveLocalProfileExtras(trackingId, updated);
                      }}
                      title={preset.label}
                      aria-label={`Select ${preset.label} avatar`}
                      className={`h-10 rounded-xl bg-gradient-to-br ${preset.gradient} flex items-center justify-center text-xl cursor-pointer transition active:scale-95 ${
                        isSelected
                          ? 'ring-2 ring-amber-200 scale-[1.03]'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                    >
                      {preset.emoji}
                    </button>
                  );
                })}
              </div>

              {/* Display Name */}
              <div className="space-y-1">
                <label
                  htmlFor="edit-profile-display-name"
                  className="block text-[10.5px] font-bold uppercase tracking-wider text-zinc-400"
                >
                  Display Name (Leaderboard)
                </label>
                <input
                  id="edit-profile-display-name"
                  type="text"
                  maxLength={32}
                  value={profileNameDraft}
                  onChange={(e) => setProfileNameDraft(e.target.value)}
                  placeholder="Enter display name..."
                  className="w-full h-10 px-3 rounded-xl bg-[#07070A] border border-amber-400/35 focus:border-amber-300 text-sm text-white focus:outline-none"
                />
              </div>

              {/* Bio / Status */}
              <div className="space-y-1">
                <label
                  htmlFor="edit-profile-bio"
                  className="block text-[10.5px] font-bold uppercase tracking-wider text-zinc-400"
                >
                  Bio / Status
                </label>
                <input
                  id="edit-profile-bio"
                  type="text"
                  maxLength={90}
                  value={profileBioDraft}
                  onChange={(e) => setProfileBioDraft(e.target.value)}
                  placeholder="Drama lover · Watching live on DramaWin"
                  className="w-full h-10 px-3 rounded-xl bg-[#07070A] border border-white/15 focus:border-amber-300 text-xs sm:text-sm text-zinc-100 focus:outline-none"
                />
              </div>

              {profileError && <p className="text-xs text-rose-400">{profileError}</p>}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setProfileEditing(false)}
                  className="h-9 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-zinc-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={profileSaving}
                  className="h-9 px-4 rounded-xl gold-gradient-bg text-[#181307] text-xs font-extrabold inline-flex items-center gap-1.5 hover:brightness-105 disabled:opacity-60 cursor-pointer"
                >
                  {profileSaving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
