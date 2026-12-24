import type { LeaderboardUserAvatar } from '../components/LeaderboardTab';

const PROFILE_STORAGE_PREFIX = 'dramawin_profile_card_v1_';

export interface LocalProfileExtras {
  bio: string;
  avatarPresetId: string;
  customAvatarDataUrl: string | null;
}

export interface AvatarPreset {
  id: string;
  emoji: string;
  label: string;
  gradient: string;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'crown', emoji: '👑', label: 'VIP Crown', gradient: 'from-[#E11D48] via-[#BE123C] to-orange-600' },
  { id: 'clapper', emoji: '🎬', label: 'Cinema', gradient: 'from-rose-600 via-[#E11D48] to-[#5C1D2E]' },
  { id: 'fire', emoji: '🔥', label: 'Hot Streak', gradient: 'from-[#FF6B00] via-red-500 to-rose-600' },
  { id: 'star', emoji: '🌟', label: 'Rising Star', gradient: 'from-[#FDA4AF] via-[#E11D48] to-[#2E0D17]' },
  { id: 'popcorn', emoji: '🍿', label: 'Watch Party', gradient: 'from-rose-500 via-[#E11D48] to-[#FF6B00]' },
  { id: 'gem', emoji: '💎', label: 'Diamond', gradient: 'from-emerald-400 via-teal-500 to-rose-600' },
  { id: 'mask', emoji: '🎭', label: 'Drama Fan', gradient: 'from-rose-500 via-[#BE123C] to-[#2E0D17]' },
  { id: 'bolt', emoji: '⚡', label: 'Legend', gradient: 'from-[#E11D48] via-[#BE123C] to-[#FF6B00]' },
];

export const DEFAULT_BIO = 'Binge-watching AI dramas 🍿';

export function loadLocalProfileExtras(trackingId: string): LocalProfileExtras {
  const defaults: LocalProfileExtras = {
    bio: DEFAULT_BIO,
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

export function saveLocalProfileExtras(trackingId: string, extras: LocalProfileExtras): void {
  if (typeof window === 'undefined' || !trackingId) return;
  try {
    window.localStorage.setItem(`${PROFILE_STORAGE_PREFIX}${trackingId}`, JSON.stringify(extras));
  } catch {
    // Ignore storage quota errors
  }
}

export function resizeImageToAvatarDataUrl(file: File): Promise<string> {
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

export function readProfileAvatarForLeaderboard(trackingId: string): LeaderboardUserAvatar {
  const extras = loadLocalProfileExtras(trackingId);
  const preset =
    AVATAR_PRESETS.find((p) => p.id === extras.avatarPresetId) || AVATAR_PRESETS[0];
  return {
    customAvatarDataUrl: extras.customAvatarDataUrl,
    emoji: preset.emoji,
    gradient: preset.gradient,
  };
}
