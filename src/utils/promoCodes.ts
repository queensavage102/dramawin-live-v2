export interface PromoCodeItem {
  code: string;
  coins: number;
  createdAt: number;
}

const CUSTOM_CODES_STORAGE_KEY = 'dramawin_custom_promo_codes_v1';

const DEFAULT_PROMO_CODES: PromoCodeItem[] = [
  { code: 'WELCOME500', coins: 500, createdAt: Date.now() },
  { code: 'DRAMAWIN', coins: 1000, createdAt: Date.now() },
  { code: 'SOVEREIGN', coins: 2000, createdAt: Date.now() },
  { code: 'TELEGRAM500', coins: 500, createdAt: Date.now() },
];

export function getStoredPromoCodes(): PromoCodeItem[] {
  if (typeof window === 'undefined') return DEFAULT_PROMO_CODES;
  try {
    const raw = window.localStorage.getItem(CUSTOM_CODES_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(CUSTOM_CODES_STORAGE_KEY, JSON.stringify(DEFAULT_PROMO_CODES));
      return DEFAULT_PROMO_CODES;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_PROMO_CODES;
  } catch {
    return DEFAULT_PROMO_CODES;
  }
}

export function savePromoCode(code: string, coins: number): PromoCodeItem[] {
  const clean = code.trim().toUpperCase();
  if (!clean) return getStoredPromoCodes();
  const existing = getStoredPromoCodes().filter((p) => p.code.toUpperCase() !== clean);
  const next = [{ code: clean, coins: Math.max(50, Math.round(coins)), createdAt: Date.now() }, ...existing];
  try {
    window.localStorage.setItem(CUSTOM_CODES_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function deletePromoCode(code: string): PromoCodeItem[] {
  const clean = code.trim().toUpperCase();
  const next = getStoredPromoCodes().filter((p) => p.code.toUpperCase() !== clean);
  try {
    window.localStorage.setItem(CUSTOM_CODES_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function generateRandomPromoCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let res = 'DW';
  for (let i = 0; i < 6; i++) {
    res += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return res;
}
