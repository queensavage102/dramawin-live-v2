import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, auth, db } from '../firebase';
import {
  AnalyticsConversionKey,
  AnalyticsDeviceType,
  AnalyticsPageKey,
  AnalyticsSessionRecord,
  AnalyticsVisitorRecord,
  CampaignPerformanceItem,
  ConversionStepItem,
  DailyTrafficPoint,
  PageActivityItem,
  TrafficDateFilter,
  TrafficInsightsDashboardData,
  TrafficSourceBreakdownItem,
} from '../types';

const ANALYTICS_VISITORS_COLLECTION = 'analytics_visitors';
const ANALYTICS_SESSIONS_COLLECTION = 'analytics_sessions';
const WATCH_LOBBIES_COLLECTION = 'lobbies';
const PAID_CUSTOM_ROOMS_COLLECTION = 'paid_custom_rooms';

const VISITOR_STORAGE_KEY = 'dramawin_analytics_visitor_v1';
const SESSION_STORAGE_KEY = 'dramawin_analytics_session_v1';
const OPT_OUT_STORAGE_KEY = 'dramawin_analytics_opt_out_v1';

const SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const FLUSH_DEBOUNCE_MS = 650;

export const PAGE_ACTIVITY_LABELS: Record<AnalyticsPageKey, string> = {
  home: 'Homepage',
  ai_short_dramas: 'AI Short Dramas',
  video_page: 'Video Pages',
  watch_lobby: 'Watch Lobby',
  creator_profile: 'Creator Profiles',
  creator_discovery: 'Creator Discovery',
  rewards: 'Rewards Section',
};

export const CONVERSION_STEP_LABELS: Record<AnalyticsConversionKey, string> = {
  visit: 'Website Visit',
  video_play: 'Video Playback',
  coin_claim: 'Coin Claim',
  registration: 'Account Registration',
  watch_room_create: 'Watch Room Created',
  watch_room_join: 'Watch Room Joined',
  creator_follow: 'Creator Follow',
};

interface AttributionContext {
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  refCode: string;
  referrerHost: string;
  landingPage: AnalyticsPageKey;
}

interface LocalVisitorState {
  visitorId: string;
  ownerUid: string;
  cloudCreated: boolean;
  firstSeenAtMs: number;
  lastSeenAtMs: number;
  firstDayKey: string;
  lastDayKey: string;
  sessionCount: number;
  isRegistered: boolean;
  registeredAtMs: number;
  hasClaimedCoin: boolean;
  hasPlayedVideo: boolean;
  hasCreatedRoom: boolean;
  hasJoinedRoom: boolean;
  hasFollowedCreator: boolean;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  refCode: string;
  referrerHost: string;
  landingPage: string;
  deviceType: AnalyticsDeviceType;
}

interface LocalSessionState {
  sessionId: string;
  visitorId: string;
  ownerUid: string;
  cloudCreated: boolean;
  dayKey: string;
  startedAtMs: number;
  lastActiveAtMs: number;
  isReturning: boolean;
  isRegistered: boolean;
  registeredAtMs: number;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  refCode: string;
  referrerHost: string;
  landingPage: string;
  deviceType: AnalyticsDeviceType;
  pagesVisited: AnalyticsPageKey[];
  pageViewCount: number;
  conversions: AnalyticsConversionKey[];
  watchRoomsCreated: number;
  watchRoomsJoined: number;
}

let cachedAttribution: AttributionContext | null = null;
let flushTimerId: number | null = null;
let flushInFlight = false;
let dirtyVisitor = false;
let dirtySession = false;
let lastTrackedPageTransition: { page: AnalyticsPageKey; atMs: number } | null = null;
let isInitialized = false;

export function toAnalyticsDayKey(dateInput: Date | number = new Date()): string {
  const d = typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDaysToDayKey(dayKey: string, deltaDays: number): string {
  const [y, m, d] = dayKey.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return toAnalyticsDayKey();
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return toAnalyticsDayKey(dt);
}

function formatShortDayLabel(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return dayKey;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function generateAnalyticsId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function cleanParamValue(raw: string | null | undefined, maxLen: number): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\w\s.\-:@/+]/g, '')
    .slice(0, maxLen);
}

function extractReferrerHost(): string {
  if (typeof document === 'undefined' || !document.referrer) return '';
  try {
    const refUrl = new URL(document.referrer);
    const refHost = refUrl.hostname.toLowerCase().replace(/^www\./, '');
    const currentHost =
      typeof window !== 'undefined'
        ? window.location.hostname.toLowerCase().replace(/^www\./, '')
        : '';
    if (!refHost || (currentHost && refHost === currentHost)) {
      return '';
    }
    return refHost.slice(0, 128);
  } catch {
    return '';
  }
}

export function detectDeviceType(): AnalyticsDeviceType {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (/ipad|tablet|playbook|silk/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua))) {
    return 'tablet';
  }
  if (/mobi|iphone|ipod|android.*mobile|opera mini|iemobile/i.test(ua)) {
    return 'mobile';
  }
  if (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerWidth <= 767) {
    return 'mobile';
  }
  return 'desktop';
}

export function isAnalyticsOptedOut(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const navDnt =
      navigator.doNotTrack ||
      (window as unknown as { doNotTrack?: string }).doNotTrack ||
      (navigator as unknown as { msDoNotTrack?: string }).msDoNotTrack;
    if (navDnt === '1' || navDnt === 'yes') {
      return true;
    }
    return window.localStorage?.getItem(OPT_OUT_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setAnalyticsOptedOut(optedOut: boolean): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (optedOut) {
      window.localStorage.setItem(OPT_OUT_STORAGE_KEY, 'true');
      dirtyVisitor = false;
      dirtySession = false;
      if (flushTimerId !== null) {
        window.clearTimeout(flushTimerId);
        flushTimerId = null;
      }
    } else {
      window.localStorage.removeItem(OPT_OUT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function isAdminPathNow(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.replace(/\/+$/, '') === '/admin';
}

/**
 * Captures UTM parameters, partner/Telegram/creator referral tags, and safe referrer domain
 * BEFORE App.tsx removes ?ref / ?invite / ?lobby query strings via history.replaceState.
 */
export function captureInitialTrafficAttribution(): AttributionContext {
  if (cachedAttribution) return cachedAttribution;

  let utmSource = '';
  let utmMedium = '';
  let utmCampaign = '';
  let refCode = '';
  let landingPage: AnalyticsPageKey = 'home';

  if (typeof window !== 'undefined') {
    try {
      const url = new URL(window.location.href);
      utmSource = cleanParamValue(url.searchParams.get('utm_source'), 80).toLowerCase();
      utmMedium = cleanParamValue(url.searchParams.get('utm_medium'), 80).toLowerCase();
      utmCampaign = cleanParamValue(url.searchParams.get('utm_campaign'), 120);

      const rawRef =
        url.searchParams.get('ref') ||
        url.searchParams.get('invite') ||
        url.searchParams.get('partner') ||
        url.searchParams.get('tg') ||
        '';
      refCode = cleanParamValue(rawRef, 128);

      const tabParam = (url.searchParams.get('tab') || '').toLowerCase();
      if (tabParam === 'foryou' || tabParam === 'shorts') {
        landingPage = 'ai_short_dramas';
      } else if (tabParam === 'vault' || tabParam === 'boost' || tabParam === 'rewards') {
        landingPage = 'rewards';
      } else if (url.searchParams.get('room') || url.searchParams.get('lobby') || url.searchParams.get('party')) {
        landingPage = 'watch_lobby';
      } else if (url.searchParams.get('creator')) {
        landingPage = 'creator_profile';
      }
    } catch {
      // Ignore malformed URLs
    }
  }

  const referrerHost = extractReferrerHost();
  if (!utmSource && referrerHost) {
    if (referrerHost === 't.me' || referrerHost.endsWith('.telegram.org') || referrerHost === 'telegram.me') {
      utmSource = 'telegram';
      if (!utmMedium) utmMedium = 'referral';
    }
  }

  cachedAttribution = {
    utmSource,
    utmMedium,
    utmCampaign,
    refCode,
    referrerHost,
    landingPage,
  };
  return cachedAttribution;
}

function readLocalVisitor(): LocalVisitorState | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalVisitorState>;
    if (!parsed.visitorId || !/^[a-zA-Z0-9_\-]{6,80}$/.test(parsed.visitorId)) return null;
    return {
      visitorId: parsed.visitorId,
      ownerUid: typeof parsed.ownerUid === 'string' ? parsed.ownerUid : '',
      cloudCreated: Boolean(parsed.cloudCreated),
      firstSeenAtMs: typeof parsed.firstSeenAtMs === 'number' ? parsed.firstSeenAtMs : Date.now(),
      lastSeenAtMs: typeof parsed.lastSeenAtMs === 'number' ? parsed.lastSeenAtMs : Date.now(),
      firstDayKey: typeof parsed.firstDayKey === 'string' && parsed.firstDayKey ? parsed.firstDayKey : toAnalyticsDayKey(),
      lastDayKey: typeof parsed.lastDayKey === 'string' && parsed.lastDayKey ? parsed.lastDayKey : toAnalyticsDayKey(),
      sessionCount: typeof parsed.sessionCount === 'number' && parsed.sessionCount >= 1 ? parsed.sessionCount : 1,
      isRegistered: Boolean(parsed.isRegistered),
      registeredAtMs: typeof parsed.registeredAtMs === 'number' ? parsed.registeredAtMs : 0,
      hasClaimedCoin: Boolean(parsed.hasClaimedCoin),
      hasPlayedVideo: Boolean(parsed.hasPlayedVideo),
      hasCreatedRoom: Boolean(parsed.hasCreatedRoom),
      hasJoinedRoom: Boolean(parsed.hasJoinedRoom),
      hasFollowedCreator: Boolean(parsed.hasFollowedCreator),
      utmSource: typeof parsed.utmSource === 'string' ? parsed.utmSource : '',
      utmMedium: typeof parsed.utmMedium === 'string' ? parsed.utmMedium : '',
      utmCampaign: typeof parsed.utmCampaign === 'string' ? parsed.utmCampaign : '',
      refCode: typeof parsed.refCode === 'string' ? parsed.refCode : '',
      referrerHost: typeof parsed.referrerHost === 'string' ? parsed.referrerHost : '',
      landingPage: typeof parsed.landingPage === 'string' && parsed.landingPage ? parsed.landingPage : 'home',
      deviceType:
        parsed.deviceType === 'mobile' || parsed.deviceType === 'tablet' || parsed.deviceType === 'desktop'
          ? parsed.deviceType
          : detectDeviceType(),
    };
  } catch {
    return null;
  }
}

function writeLocalVisitor(state: LocalVisitorState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(VISITOR_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota restrictions
  }
}

function readLocalSession(): LocalSessionState | null {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalSessionState>;
    if (!parsed.sessionId || !/^[a-zA-Z0-9_\-]{6,80}$/.test(parsed.sessionId)) return null;
    return {
      sessionId: parsed.sessionId,
      visitorId: typeof parsed.visitorId === 'string' ? parsed.visitorId : '',
      ownerUid: typeof parsed.ownerUid === 'string' ? parsed.ownerUid : '',
      cloudCreated: Boolean(parsed.cloudCreated),
      dayKey: typeof parsed.dayKey === 'string' && parsed.dayKey ? parsed.dayKey : toAnalyticsDayKey(),
      startedAtMs: typeof parsed.startedAtMs === 'number' ? parsed.startedAtMs : Date.now(),
      lastActiveAtMs: typeof parsed.lastActiveAtMs === 'number' ? parsed.lastActiveAtMs : Date.now(),
      isReturning: Boolean(parsed.isReturning),
      isRegistered: Boolean(parsed.isRegistered),
      registeredAtMs: typeof parsed.registeredAtMs === 'number' ? parsed.registeredAtMs : 0,
      utmSource: typeof parsed.utmSource === 'string' ? parsed.utmSource : '',
      utmMedium: typeof parsed.utmMedium === 'string' ? parsed.utmMedium : '',
      utmCampaign: typeof parsed.utmCampaign === 'string' ? parsed.utmCampaign : '',
      refCode: typeof parsed.refCode === 'string' ? parsed.refCode : '',
      referrerHost: typeof parsed.referrerHost === 'string' ? parsed.referrerHost : '',
      landingPage: typeof parsed.landingPage === 'string' && parsed.landingPage ? parsed.landingPage : 'home',
      deviceType:
        parsed.deviceType === 'mobile' || parsed.deviceType === 'tablet' || parsed.deviceType === 'desktop'
          ? parsed.deviceType
          : detectDeviceType(),
      pagesVisited: Array.isArray(parsed.pagesVisited)
        ? (parsed.pagesVisited.filter((p): p is AnalyticsPageKey => typeof p === 'string').slice(0, 30))
        : [],
      pageViewCount: typeof parsed.pageViewCount === 'number' ? parsed.pageViewCount : 0,
      conversions: Array.isArray(parsed.conversions)
        ? (parsed.conversions.filter((c): c is AnalyticsConversionKey => typeof c === 'string').slice(0, 20))
        : ['visit'],
      watchRoomsCreated: typeof parsed.watchRoomsCreated === 'number' ? parsed.watchRoomsCreated : 0,
      watchRoomsJoined: typeof parsed.watchRoomsJoined === 'number' ? parsed.watchRoomsJoined : 0,
    };
  } catch {
    return null;
  }
}

function writeLocalSession(state: LocalSessionState): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage restrictions
  }
}

function ensureLocalVisitorAndSession(initialPage: AnalyticsPageKey = 'home'): {
  visitor: LocalVisitorState;
  session: LocalSessionState;
} {
  const attr = captureInitialTrafficAttribution();
  const nowMs = Date.now();
  const todayKey = toAnalyticsDayKey(nowMs);
  const deviceType = detectDeviceType();
  const currentUid = auth.currentUser?.uid || '';

  let visitor = readLocalVisitor();
  let session = readLocalSession();

  const existingVisitor = Boolean(visitor);
  let startedNewSession = false;

  if (!visitor) {
    visitor = {
      visitorId: generateAnalyticsId('dwv'),
      ownerUid: currentUid,
      cloudCreated: false,
      firstSeenAtMs: nowMs,
      lastSeenAtMs: nowMs,
      firstDayKey: todayKey,
      lastDayKey: todayKey,
      sessionCount: 1,
      isRegistered: false,
      registeredAtMs: 0,
      hasClaimedCoin: false,
      hasPlayedVideo: false,
      hasCreatedRoom: false,
      hasJoinedRoom: false,
      hasFollowedCreator: false,
      utmSource: attr.utmSource,
      utmMedium: attr.utmMedium,
      utmCampaign: attr.utmCampaign,
      refCode: attr.refCode,
      referrerHost: attr.referrerHost,
      landingPage: initialPage || attr.landingPage,
      deviceType,
    };
    startedNewSession = true;
    dirtyVisitor = true;
  }

  const sessionExpired =
    !session ||
    session.visitorId !== visitor.visitorId ||
    session.dayKey !== todayKey ||
    nowMs - session.lastActiveAtMs > SESSION_IDLE_TIMEOUT_MS;

  if (sessionExpired) {
    const hasNewAttribution = Boolean(
      attr.utmSource || attr.utmCampaign || attr.refCode || attr.referrerHost
    );
    const isReturning = existingVisitor && (visitor.sessionCount >= 1 || visitor.firstDayKey !== todayKey);

    if (existingVisitor) {
      visitor = {
        ...visitor,
        lastSeenAtMs: nowMs,
        lastDayKey: todayKey,
        sessionCount: Math.min(100000, visitor.sessionCount + 1),
        deviceType,
        // Preserve first-touch on visitor unless it was empty and we now have attribution
        utmSource: visitor.utmSource || attr.utmSource,
        utmMedium: visitor.utmMedium || attr.utmMedium,
        utmCampaign: visitor.utmCampaign || attr.utmCampaign,
        refCode: visitor.refCode || attr.refCode,
        referrerHost: visitor.referrerHost || attr.referrerHost,
      };
      dirtyVisitor = true;
    }

    const landing = attr.landingPage || initialPage || 'home';
    session = {
      sessionId: generateAnalyticsId('dws'),
      visitorId: visitor.visitorId,
      ownerUid: currentUid,
      cloudCreated: false,
      dayKey: todayKey,
      startedAtMs: nowMs,
      lastActiveAtMs: nowMs,
      isReturning,
      isRegistered: visitor.isRegistered,
      registeredAtMs: visitor.registeredAtMs,
      utmSource: hasNewAttribution ? attr.utmSource : visitor.utmSource,
      utmMedium: hasNewAttribution ? attr.utmMedium : visitor.utmMedium,
      utmCampaign: hasNewAttribution ? attr.utmCampaign : visitor.utmCampaign,
      refCode: hasNewAttribution ? attr.refCode : visitor.refCode,
      referrerHost: hasNewAttribution ? attr.referrerHost : visitor.referrerHost,
      landingPage: landing,
      deviceType,
      pagesVisited: [landing],
      pageViewCount: 1,
      conversions: ['visit'],
      watchRoomsCreated: 0,
      watchRoomsJoined: 0,
    };
    startedNewSession = true;
    dirtySession = true;
  }

  writeLocalVisitor(visitor);
  if (session) {
    writeLocalSession(session);
  }

  if (startedNewSession) {
    dirtyVisitor = true;
    dirtySession = true;
  }

  return { visitor, session: session! };
}

function buildVisitorPayload(v: LocalVisitorState, uid: string): Omit<AnalyticsVisitorRecord, 'createdAt' | 'updatedAt'> {
  return {
    visitorId: v.visitorId.slice(0, 80),
    uid: uid.slice(0, 128),
    firstSeenAtMs: Math.max(0, Math.floor(v.firstSeenAtMs)),
    lastSeenAtMs: Math.max(0, Math.floor(v.lastSeenAtMs)),
    firstDayKey: v.firstDayKey.slice(0, 16),
    lastDayKey: v.lastDayKey.slice(0, 16),
    sessionCount: Math.max(1, Math.min(100000, Math.floor(v.sessionCount))),
    isRegistered: Boolean(v.isRegistered),
    registeredAtMs: Math.max(0, Math.floor(v.registeredAtMs || 0)),
    hasClaimedCoin: Boolean(v.hasClaimedCoin),
    hasPlayedVideo: Boolean(v.hasPlayedVideo),
    hasCreatedRoom: Boolean(v.hasCreatedRoom),
    hasJoinedRoom: Boolean(v.hasJoinedRoom),
    hasFollowedCreator: Boolean(v.hasFollowedCreator),
    utmSource: v.utmSource.slice(0, 80),
    utmMedium: v.utmMedium.slice(0, 80),
    utmCampaign: v.utmCampaign.slice(0, 120),
    refCode: v.refCode.slice(0, 128),
    referrerHost: v.referrerHost.slice(0, 128),
    landingPage: v.landingPage.slice(0, 64),
    deviceType: v.deviceType,
  };
}

function buildSessionPayload(s: LocalSessionState, uid: string): Omit<AnalyticsSessionRecord, 'createdAt' | 'updatedAt'> {
  return {
    sessionId: s.sessionId.slice(0, 80),
    visitorId: s.visitorId.slice(0, 80),
    uid: uid.slice(0, 128),
    dayKey: s.dayKey.slice(0, 16),
    startedAtMs: Math.max(0, Math.floor(s.startedAtMs)),
    lastActiveAtMs: Math.max(0, Math.floor(s.lastActiveAtMs)),
    isReturning: Boolean(s.isReturning),
    isRegistered: Boolean(s.isRegistered),
    registeredAtMs: Math.max(0, Math.floor(s.registeredAtMs || 0)),
    utmSource: s.utmSource.slice(0, 80),
    utmMedium: s.utmMedium.slice(0, 80),
    utmCampaign: s.utmCampaign.slice(0, 120),
    refCode: s.refCode.slice(0, 128),
    referrerHost: s.referrerHost.slice(0, 128),
    landingPage: s.landingPage.slice(0, 64),
    deviceType: s.deviceType,
    pagesVisited: Array.from(new Set(s.pagesVisited)).slice(0, 30),
    pageViewCount: Math.max(0, Math.min(10000, Math.floor(s.pageViewCount))),
    conversions: Array.from(new Set(s.conversions)).slice(0, 20),
    watchRoomsCreated: Math.max(0, Math.min(500, Math.floor(s.watchRoomsCreated))),
    watchRoomsJoined: Math.max(0, Math.min(500, Math.floor(s.watchRoomsJoined))),
  };
}

function scheduleFlush(immediate = false): void {
  if (typeof window === 'undefined' || isAnalyticsOptedOut() || isAdminPathNow()) return;
  if (immediate) {
    if (flushTimerId !== null) {
      window.clearTimeout(flushTimerId);
      flushTimerId = null;
    }
    void flushPendingAnalytics();
    return;
  }
  if (flushTimerId !== null) return;
  flushTimerId = window.setTimeout(() => {
    flushTimerId = null;
    void flushPendingAnalytics();
  }, FLUSH_DEBOUNCE_MS);
}

/**
 * Flushes buffered visitor & session analytics to Firestore once Firebase Auth (anonymous or Google) is ready.
 * Completely non-blocking and silent on transient failures so video playback and UI are never impacted.
 */
export async function flushPendingAnalytics(): Promise<void> {
  if (flushInFlight || isAnalyticsOptedOut() || isAdminPathNow()) return;
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  if (!dirtyVisitor && !dirtySession) return;

  flushInFlight = true;
  try {
    let visitor = readLocalVisitor();
    let session = readLocalSession();

    if (dirtyVisitor && visitor) {
      dirtyVisitor = false;
      const ownerMatches = !visitor.ownerUid || visitor.ownerUid === uid;

      if (visitor.cloudCreated && !ownerMatches) {
        const rotatedVisitorId = generateAnalyticsId('dwv');
        const rotatedVisitor: LocalVisitorState = {
          ...visitor,
          visitorId: rotatedVisitorId,
          ownerUid: uid,
          cloudCreated: false,
        };
        try {
          await setDoc(doc(db, ANALYTICS_VISITORS_COLLECTION, rotatedVisitorId), {
            ...buildVisitorPayload(rotatedVisitor, uid),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          visitor = { ...rotatedVisitor, cloudCreated: true };
          writeLocalVisitor(visitor);
          if (session) {
            session = { ...session, visitorId: rotatedVisitorId };
            writeLocalSession(session);
            dirtySession = true;
          }
        } catch {
          dirtyVisitor = true;
        }
      } else if (visitor.cloudCreated && ownerMatches) {
        const visitorPayload = buildVisitorPayload(visitor, uid);
        const visitorRef = doc(db, ANALYTICS_VISITORS_COLLECTION, visitor.visitorId);
        try {
          await updateDoc(visitorRef, {
            lastSeenAtMs: visitorPayload.lastSeenAtMs,
            lastDayKey: visitorPayload.lastDayKey,
            sessionCount: visitorPayload.sessionCount,
            isRegistered: visitorPayload.isRegistered,
            registeredAtMs: visitorPayload.registeredAtMs,
            hasClaimedCoin: visitorPayload.hasClaimedCoin,
            hasPlayedVideo: visitorPayload.hasPlayedVideo,
            hasCreatedRoom: visitorPayload.hasCreatedRoom,
            hasJoinedRoom: visitorPayload.hasJoinedRoom,
            hasFollowedCreator: visitorPayload.hasFollowedCreator,
            utmSource: visitorPayload.utmSource,
            utmMedium: visitorPayload.utmMedium,
            utmCampaign: visitorPayload.utmCampaign,
            refCode: visitorPayload.refCode,
            referrerHost: visitorPayload.referrerHost,
            landingPage: visitorPayload.landingPage,
            deviceType: visitorPayload.deviceType,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (/not-found|no document to update/i.test(msg)) {
            const recreated = {
              ...visitorPayload,
              uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            await setDoc(visitorRef, recreated).catch(() => {});
            visitor = { ...visitor, ownerUid: uid, cloudCreated: true };
            writeLocalVisitor(visitor);
          } else {
            dirtyVisitor = true;
          }
        }
      } else {
        const visitorRef = doc(db, ANALYTICS_VISITORS_COLLECTION, visitor.visitorId);
        const freshPayload = {
          ...buildVisitorPayload(visitor, uid),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        try {
          await setDoc(visitorRef, freshPayload);
          visitor = { ...visitor, ownerUid: uid, cloudCreated: true };
          writeLocalVisitor(visitor);
        } catch {
          // Non-fatal: retry on next action
          dirtyVisitor = true;
        }
      }
    }

    if (dirtySession && session) {
      dirtySession = false;
      // Rotate session ID cleanly if auth user switched mid-session
      if (session.cloudCreated && session.ownerUid && session.ownerUid !== uid) {
        session = {
          ...session,
          visitorId: visitor ? visitor.visitorId : session.visitorId,
          sessionId: generateAnalyticsId('dws'),
          ownerUid: uid,
          cloudCreated: false,
        };
        writeLocalSession(session);
      } else if (visitor && session.visitorId !== visitor.visitorId && !session.cloudCreated) {
        session = {
          ...session,
          visitorId: visitor.visitorId,
        };
        writeLocalSession(session);
      }

      const sessionPayload = buildSessionPayload(session, uid);
      const sessionRef = doc(db, ANALYTICS_SESSIONS_COLLECTION, session.sessionId);

      if (session.cloudCreated) {
        try {
          await updateDoc(sessionRef, {
            lastActiveAtMs: sessionPayload.lastActiveAtMs,
            isReturning: sessionPayload.isReturning,
            isRegistered: sessionPayload.isRegistered,
            registeredAtMs: sessionPayload.registeredAtMs,
            utmSource: sessionPayload.utmSource,
            utmMedium: sessionPayload.utmMedium,
            utmCampaign: sessionPayload.utmCampaign,
            refCode: sessionPayload.refCode,
            referrerHost: sessionPayload.referrerHost,
            landingPage: sessionPayload.landingPage,
            deviceType: sessionPayload.deviceType,
            pagesVisited: sessionPayload.pagesVisited,
            pageViewCount: sessionPayload.pageViewCount,
            conversions: sessionPayload.conversions,
            watchRoomsCreated: sessionPayload.watchRoomsCreated,
            watchRoomsJoined: sessionPayload.watchRoomsJoined,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (/not-found|no document to update/i.test(msg)) {
            await setDoc(sessionRef, {
              ...sessionPayload,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }).catch(() => {});
            session = { ...session, ownerUid: uid, cloudCreated: true };
            writeLocalSession(session);
          }
        }
      } else {
        try {
          await setDoc(sessionRef, {
            ...sessionPayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          session = { ...session, ownerUid: uid, cloudCreated: true };
          writeLocalSession(session);
        } catch {
          dirtySession = true;
        }
      }
    }
  } finally {
    flushInFlight = false;
    if ((dirtyVisitor || dirtySession) && auth.currentUser?.uid) {
      scheduleFlush();
    }
  }
}

/**
 * Call once at public app startup so even unregistered visitors who leave immediately are counted.
 */
export function initAnalyticsVisit(isRegisteredNow = false): void {
  if (typeof window === 'undefined' || isAnalyticsOptedOut() || isAdminPathNow()) return;
  const { visitor, session } = ensureLocalVisitorAndSession();
  const nowMs = Date.now();

  if (isRegisteredNow && (!visitor.isRegistered || !session.isRegistered)) {
    const regMs = visitor.registeredAtMs || nowMs;
    const nextVisitor: LocalVisitorState = {
      ...visitor,
      isRegistered: true,
      registeredAtMs: regMs,
      lastSeenAtMs: nowMs,
    };
    const nextConversions = session.conversions.includes('registration')
      ? session.conversions
      : [...session.conversions, 'registration' as AnalyticsConversionKey].slice(0, 20);
    const nextSession: LocalSessionState = {
      ...session,
      isRegistered: true,
      registeredAtMs: regMs,
      lastActiveAtMs: nowMs,
      conversions: nextConversions,
    };
    writeLocalVisitor(nextVisitor);
    writeLocalSession(nextSession);
    dirtyVisitor = true;
    dirtySession = true;
  }

  if (!isInitialized) {
    isInitialized = true;
    dirtyVisitor = true;
    dirtySession = true;
  }

  scheduleFlush(Boolean(auth.currentUser?.uid));
}

/**
 * Tracks a deduplicated page view across Homepage, AI Short Dramas, Video Pages, Watch Lobby,
 * Creator Profiles, Creator Discovery, and Rewards Section.
 */
export function trackPageView(pageKey: AnalyticsPageKey): void {
  if (typeof window === 'undefined' || isAnalyticsOptedOut() || isAdminPathNow()) return;
  const nowMs = Date.now();

  // Deduplicate immediate back-to-back or React StrictMode duplicate page transitions
  if (
    lastTrackedPageTransition &&
    lastTrackedPageTransition.page === pageKey &&
    nowMs - lastTrackedPageTransition.atMs < 2500
  ) {
    return;
  }
  lastTrackedPageTransition = { page: pageKey, atMs: nowMs };

  const { visitor, session } = ensureLocalVisitorAndSession(pageKey);
  const alreadyInSession = session.pagesVisited.includes(pageKey);
  const nextPages = alreadyInSession
    ? session.pagesVisited
    : [...session.pagesVisited, pageKey].slice(0, 30);

  const nextSession: LocalSessionState = {
    ...session,
    lastActiveAtMs: nowMs,
    pagesVisited: nextPages,
    pageViewCount: Math.min(10000, session.pageViewCount + (alreadyInSession ? 0 : 1)),
  };
  const nextVisitor: LocalVisitorState = {
    ...visitor,
    lastSeenAtMs: nowMs,
    lastDayKey: toAnalyticsDayKey(nowMs),
  };

  writeLocalVisitor(nextVisitor);
  writeLocalSession(nextSession);

  if (!alreadyInSession) {
    dirtySession = true;
    dirtyVisitor = true;
    scheduleFlush();
  }
}

/**
 * Tracks conversion funnel steps without interfering with video playback or UX.
 */
export function trackConversion(event: AnalyticsConversionKey): void {
  if (typeof window === 'undefined' || isAnalyticsOptedOut() || isAdminPathNow()) return;
  const nowMs = Date.now();
  const { visitor, session } = ensureLocalVisitorAndSession();

  let changed = false;
  const nextVisitor: LocalVisitorState = {
    ...visitor,
    lastSeenAtMs: nowMs,
    lastDayKey: toAnalyticsDayKey(nowMs),
  };
  const nextSession: LocalSessionState = {
    ...session,
    lastActiveAtMs: nowMs,
  };

  if (!nextSession.conversions.includes(event)) {
    nextSession.conversions = [...nextSession.conversions, event].slice(0, 20);
    changed = true;
  }

  switch (event) {
    case 'registration':
      if (!nextVisitor.isRegistered || !nextSession.isRegistered) {
        const regMs = nextVisitor.registeredAtMs || nowMs;
        nextVisitor.isRegistered = true;
        nextVisitor.registeredAtMs = regMs;
        nextSession.isRegistered = true;
        nextSession.registeredAtMs = regMs;
        changed = true;
      }
      break;
    case 'coin_claim':
      if (!nextVisitor.hasClaimedCoin) {
        nextVisitor.hasClaimedCoin = true;
        changed = true;
      }
      break;
    case 'video_play':
      if (!nextVisitor.hasPlayedVideo) {
        nextVisitor.hasPlayedVideo = true;
        changed = true;
      }
      break;
    case 'watch_room_create':
      if (!nextVisitor.hasCreatedRoom) {
        nextVisitor.hasCreatedRoom = true;
      }
      nextSession.watchRoomsCreated = Math.min(500, nextSession.watchRoomsCreated + 1);
      changed = true;
      break;
    case 'watch_room_join':
      if (!nextVisitor.hasJoinedRoom) {
        nextVisitor.hasJoinedRoom = true;
      }
      nextSession.watchRoomsJoined = Math.min(500, nextSession.watchRoomsJoined + 1);
      changed = true;
      break;
    case 'creator_follow':
      if (!nextVisitor.hasFollowedCreator) {
        nextVisitor.hasFollowedCreator = true;
        changed = true;
      }
      break;
    case 'visit':
    default:
      break;
  }

  writeLocalVisitor(nextVisitor);
  writeLocalSession(nextSession);

  if (changed) {
    dirtyVisitor = true;
    dirtySession = true;
    scheduleFlush();
  }
}

export function markVisitorRegistered(): void {
  trackConversion('registration');
}

function classifyTrafficSource(session: AnalyticsSessionRecord): {
  sourceLabel: string;
  channelType: TrafficSourceBreakdownItem['channelType'];
} {
  const src = (session.utmSource || '').trim().toLowerCase();
  const med = (session.utmMedium || '').trim().toLowerCase();
  const ref = (session.refCode || '').trim();
  const refLower = ref.toLowerCase();
  const host = (session.referrerHost || '').trim().toLowerCase();

  if (
    src.includes('telegram') ||
    src === 'tg' ||
    host === 't.me' ||
    host === 'telegram.me' ||
    host.endsWith('.telegram.org') ||
    refLower.startsWith('tg_') ||
    refLower.startsWith('telegram')
  ) {
    return { sourceLabel: 'Telegram Channels & Groups', channelType: 'telegram' };
  }

  if (
    src.includes('creator') ||
    med.includes('creator') ||
    refLower.startsWith('creator_') ||
    refLower.startsWith('partner_')
  ) {
    return { sourceLabel: 'Creators & Promo Partners', channelType: 'creator_partner' };
  }

  if (src.includes('tiktok') || host.includes('tiktok.com')) {
    return { sourceLabel: 'TikTok', channelType: 'social' };
  }
  if (src.includes('youtube') || src === 'yt' || host.includes('youtube.com') || host === 'youtu.be') {
    return { sourceLabel: 'YouTube', channelType: 'social' };
  }
  if (src.includes('instagram') || src === 'ig' || host.includes('instagram.com')) {
    return { sourceLabel: 'Instagram', channelType: 'social' };
  }
  if (src.includes('whatsapp') || src === 'wa' || host.includes('whatsapp.com')) {
    return { sourceLabel: 'WhatsApp Groups', channelType: 'social' };
  }
  if (src.includes('facebook') || src === 'fb' || host.includes('facebook.com')) {
    return { sourceLabel: 'Facebook', channelType: 'social' };
  }
  if (src === 'x' || src.includes('twitter') || host === 't.co' || host.includes('x.com') || host.includes('twitter.com')) {
    return { sourceLabel: 'X (Twitter)', channelType: 'social' };
  }

  if (src) {
    return {
      sourceLabel: src.charAt(0).toUpperCase() + src.slice(1),
      channelType: 'campaign',
    };
  }

  if (ref) {
    return { sourceLabel: 'Partner / Friend Referrals', channelType: 'referral' };
  }

  if (host) {
    return { sourceLabel: host, channelType: 'referral' };
  }

  return { sourceLabel: 'Direct / Bookmark', channelType: 'direct' };
}

function buildCampaignKey(s: AnalyticsSessionRecord): string | null {
  const campaign = (s.utmCampaign || '').trim();
  const source = (s.utmSource || '').trim();
  const medium = (s.utmMedium || '').trim();
  const ref = (s.refCode || '').trim();
  if (!campaign && !source && !ref) return null;
  return `${campaign.toLowerCase()}::${source.toLowerCase()}::${medium.toLowerCase()}::${ref.toLowerCase()}`;
}

function computeDateWindow(filter: TrafficDateFilter, todayKey: string): {
  startDay: string;
  endDay: string;
} {
  if (filter.preset === 'today') {
    return { startDay: todayKey, endDay: todayKey };
  }
  if (filter.preset === '7d') {
    return { startDay: addDaysToDayKey(todayKey, -6), endDay: todayKey };
  }
  if (filter.preset === '30d') {
    return { startDay: addDaysToDayKey(todayKey, -29), endDay: todayKey };
  }
  if (filter.preset === 'custom') {
    const start = filter.startDate && /^\d{4}-\d{2}-\d{2}$/.test(filter.startDate)
      ? filter.startDate
      : addDaysToDayKey(todayKey, -29);
    const end = filter.endDate && /^\d{4}-\d{2}-\d{2}$/.test(filter.endDate)
      ? filter.endDate
      : todayKey;
    return start <= end ? { startDay: start, endDay: end } : { startDay: end, endDay: start };
  }
  // 'all'
  return { startDay: '2024-01-01', endDay: todayKey };
}

function enumerateDayKeys(startDay: string, endDay: string, maxDays = 60): string[] {
  const keys: string[] = [];
  let cursor = startDay;
  let guard = 0;
  while (cursor <= endDay && guard < maxDays) {
    keys.push(cursor);
    cursor = addDaysToDayKey(cursor, 1);
    guard += 1;
  }
  return keys;
}

/**
 * Admin-only query & aggregator for DramaWin Traffic Insights.
 * Reads ONLY real Firestore analytics_visitors, analytics_sessions, lobbies, and paid_custom_rooms docs.
 * Returns zero fake/sample metrics.
 */
export async function fetchTrafficInsightsDashboard(
  filter: TrafficDateFilter
): Promise<TrafficInsightsDashboardData> {
  const todayKey = toAnalyticsDayKey();
  const last7Start = addDaysToDayKey(todayKey, -6);
  const last30Start = addDaysToDayKey(todayKey, -29);
  const { startDay, endDay } = computeDateWindow(filter, todayKey);
  const queryFloorDay = startDay < last30Start ? startDay : last30Start;

  // Bounded admin-only queries (one-time getDocs, zero snapshot listeners)
  const sessionsQuery =
    filter.preset === 'all'
      ? query(collection(db, ANALYTICS_SESSIONS_COLLECTION), limit(2500))
      : query(
          collection(db, ANALYTICS_SESSIONS_COLLECTION),
          where('dayKey', '>=', queryFloorDay),
          limit(2500)
        );

  const visitorsQuery = query(collection(db, ANALYTICS_VISITORS_COLLECTION), limit(2500));
  const lobbiesQuery = query(collection(db, WATCH_LOBBIES_COLLECTION), limit(200));
  const paidRoomsQuery = query(collection(db, PAID_CUSTOM_ROOMS_COLLECTION), limit(200));

  let sessionDocs: AnalyticsSessionRecord[] = [];
  let visitorDocs: AnalyticsVisitorRecord[] = [];
  let lobbyDocs: Record<string, unknown>[] = [];
  let paidRoomDocs: Record<string, unknown>[] = [];

  try {
    const [sessionsSnap, visitorsSnap, lobbiesSnap, paidSnap] = await Promise.all([
      getDocs(sessionsQuery),
      getDocs(visitorsQuery),
      getDocs(lobbiesQuery).catch(() => null),
      getDocs(paidRoomsQuery).catch(() => null),
    ]);

    sessionDocs = sessionsSnap.docs.map((d) => d.data() as AnalyticsSessionRecord);
    visitorDocs = visitorsSnap.docs.map((d) => d.data() as AnalyticsVisitorRecord);
    lobbyDocs = lobbiesSnap ? lobbiesSnap.docs.map((d) => d.data() as Record<string, unknown>) : [];
    paidRoomDocs = paidSnap ? paidSnap.docs.map((d) => d.data() as Record<string, unknown>) : [];
  } catch (err) {
    const errMessage = err instanceof Error ? err.message : String(err);
    console.error(
      `Analytics query failed (${OperationType.LIST} on ${ANALYTICS_SESSIONS_COLLECTION}): ${errMessage}`
    );
    throw err;
  }

  // Build visitor lookup map
  const visitorMap = new Map<string, AnalyticsVisitorRecord>();
  for (const v of visitorDocs) {
    if (v?.visitorId) {
      visitorMap.set(v.visitorId, v);
    }
  }

  // Global & window unique visitor sets across sessions & visitors
  const totalVisitorIds = new Set<string>(visitorMap.keys());
  const todayVisitorIds = new Set<string>();
  const last7VisitorIds = new Set<string>();
  const last30VisitorIds = new Set<string>();

  for (const v of visitorDocs) {
    if (v.lastDayKey === todayKey) todayVisitorIds.add(v.visitorId);
    if (v.lastDayKey >= last7Start && v.lastDayKey <= todayKey) last7VisitorIds.add(v.visitorId);
    if (v.lastDayKey >= last30Start && v.lastDayKey <= todayKey) last30VisitorIds.add(v.visitorId);
  }

  for (const s of sessionDocs) {
    if (!s?.visitorId) continue;
    totalVisitorIds.add(s.visitorId);
    if (s.dayKey === todayKey) todayVisitorIds.add(s.visitorId);
    if (s.dayKey >= last7Start && s.dayKey <= todayKey) last7VisitorIds.add(s.visitorId);
    if (s.dayKey >= last30Start && s.dayKey <= todayKey) last30VisitorIds.add(s.visitorId);
  }

  const rangeSessionsList = sessionDocs.filter(
    (s) => s.dayKey >= startDay && s.dayKey <= endDay
  );

  // Aggregate unique visitors inside the selected range
  interface RangeVisitorAgg {
    visitorId: string;
    isReturning: boolean;
    isRegistered: boolean;
    isActive: boolean;
    conversions: Set<AnalyticsConversionKey>;
  }

  const rangeVisitorAggMap = new Map<string, RangeVisitorAgg>();

  const getOrInitAgg = (visitorId: string): RangeVisitorAgg => {
    const existing = rangeVisitorAggMap.get(visitorId);
    if (existing) return existing;
    const vDoc = visitorMap.get(visitorId);
    const agg: RangeVisitorAgg = {
      visitorId,
      isReturning: Boolean(vDoc && (vDoc.sessionCount > 1 || vDoc.firstDayKey < startDay)),
      isRegistered: Boolean(vDoc?.isRegistered),
      isActive: Boolean(
        vDoc &&
          (vDoc.hasClaimedCoin ||
            vDoc.hasPlayedVideo ||
            vDoc.hasCreatedRoom ||
            vDoc.hasJoinedRoom ||
            vDoc.hasFollowedCreator)
      ),
      conversions: new Set<AnalyticsConversionKey>(['visit']),
    };
    if (vDoc?.isRegistered) agg.conversions.add('registration');
    if (vDoc?.hasClaimedCoin) agg.conversions.add('coin_claim');
    if (vDoc?.hasPlayedVideo) agg.conversions.add('video_play');
    if (vDoc?.hasCreatedRoom) agg.conversions.add('watch_room_create');
    if (vDoc?.hasJoinedRoom) agg.conversions.add('watch_room_join');
    if (vDoc?.hasFollowedCreator) agg.conversions.add('creator_follow');
    rangeVisitorAggMap.set(visitorId, agg);
    return agg;
  };

  let roomsCreatedInRange = 0;
  let roomsJoinedInRange = 0;

  // Source aggregation
  const sourceAggMap = new Map<
    string,
    {
      sourceLabel: string;
      channelType: TrafficSourceBreakdownItem['channelType'];
      sessions: number;
      visitors: Set<string>;
      registeredVisitors: Set<string>;
    }
  >();

  // Campaign aggregation
  const campaignAggMap = new Map<
    string,
    {
      campaignKey: string;
      utmCampaign: string;
      utmSource: string;
      utmMedium: string;
      refCode: string;
      sessions: number;
      visitors: Set<string>;
      registeredVisitors: Set<string>;
      videoPlays: Set<string>;
    }
  >();

  // Page aggregation
  const pageAggMap = new Map<
    AnalyticsPageKey,
    { sessions: number; visitors: Set<string> }
  >();
  (Object.keys(PAGE_ACTIVITY_LABELS) as AnalyticsPageKey[]).forEach((key) => {
    pageAggMap.set(key, { sessions: 0, visitors: new Set<string>() });
  });

  // Conversion session counters
  const conversionSessionCounts = new Map<AnalyticsConversionKey, number>();
  (Object.keys(CONVERSION_STEP_LABELS) as AnalyticsConversionKey[]).forEach((key) => {
    conversionSessionCounts.set(key, 0);
  });

  // Device breakdown
  const deviceCounts: Record<AnalyticsDeviceType, number> = {
    mobile: 0,
    desktop: 0,
    tablet: 0,
  };

  // Daily series map
  const dailyMap = new Map<
    string,
    {
      uniqueVisitors: Set<string>;
      sessions: number;
      newVisitors: Set<string>;
      returningVisitors: Set<string>;
      registeredUsers: Set<string>;
    }
  >();

  for (const s of rangeSessionsList) {
    const agg = getOrInitAgg(s.visitorId);
    if (s.isReturning) agg.isReturning = true;
    if (s.isRegistered) {
      agg.isRegistered = true;
      agg.conversions.add('registration');
    }

    const sessionConversions = Array.isArray(s.conversions) ? s.conversions : [];
    for (const c of sessionConversions) {
      const convKey = c as AnalyticsConversionKey;
      if (convKey in CONVERSION_STEP_LABELS) {
        agg.conversions.add(convKey);
        conversionSessionCounts.set(convKey, (conversionSessionCounts.get(convKey) || 0) + 1);
        if (
          convKey === 'video_play' ||
          convKey === 'coin_claim' ||
          convKey === 'watch_room_create' ||
          convKey === 'watch_room_join' ||
          convKey === 'creator_follow'
        ) {
          agg.isActive = true;
        }
      }
    }

    roomsCreatedInRange += typeof s.watchRoomsCreated === 'number' ? s.watchRoomsCreated : 0;
    roomsJoinedInRange += typeof s.watchRoomsJoined === 'number' ? s.watchRoomsJoined : 0;

    // Device
    const dev: AnalyticsDeviceType =
      s.deviceType === 'mobile' || s.deviceType === 'tablet' ? s.deviceType : 'desktop';
    deviceCounts[dev] += 1;

    // Daily bucket
    let dayBucket = dailyMap.get(s.dayKey);
    if (!dayBucket) {
      dayBucket = {
        uniqueVisitors: new Set<string>(),
        sessions: 0,
        newVisitors: new Set<string>(),
        returningVisitors: new Set<string>(),
        registeredUsers: new Set<string>(),
      };
      dailyMap.set(s.dayKey, dayBucket);
    }
    dayBucket.uniqueVisitors.add(s.visitorId);
    dayBucket.sessions += 1;
    if (s.isReturning) {
      dayBucket.returningVisitors.add(s.visitorId);
    } else {
      dayBucket.newVisitors.add(s.visitorId);
    }
    if (s.isRegistered || agg.isRegistered) {
      dayBucket.registeredUsers.add(s.visitorId);
    }

    // Traffic Source
    const { sourceLabel, channelType } = classifyTrafficSource(s);
    const srcBucket = sourceAggMap.get(sourceLabel) || {
      sourceLabel,
      channelType,
      sessions: 0,
      visitors: new Set<string>(),
      registeredVisitors: new Set<string>(),
    };
    srcBucket.sessions += 1;
    srcBucket.visitors.add(s.visitorId);
    if (s.isRegistered || agg.isRegistered) {
      srcBucket.registeredVisitors.add(s.visitorId);
    }
    sourceAggMap.set(sourceLabel, srcBucket);

    // Campaign / UTM / Referral Partner
    const campKey = buildCampaignKey(s);
    if (campKey) {
      const campBucket = campaignAggMap.get(campKey) || {
        campaignKey: campKey,
        utmCampaign: s.utmCampaign || '',
        utmSource: s.utmSource || '',
        utmMedium: s.utmMedium || '',
        refCode: s.refCode || '',
        sessions: 0,
        visitors: new Set<string>(),
        registeredVisitors: new Set<string>(),
        videoPlays: new Set<string>(),
      };
      campBucket.sessions += 1;
      campBucket.visitors.add(s.visitorId);
      if (s.isRegistered || agg.isRegistered) {
        campBucket.registeredVisitors.add(s.visitorId);
      }
      if (sessionConversions.includes('video_play')) {
        campBucket.videoPlays.add(s.visitorId);
      }
      campaignAggMap.set(campKey, campBucket);
    }

    // Pages visited
    const visitedPages = Array.isArray(s.pagesVisited) ? s.pagesVisited : [];
    for (const rawPage of visitedPages) {
      const pk = rawPage as AnalyticsPageKey;
      const pBucket = pageAggMap.get(pk);
      if (pBucket) {
        pBucket.sessions += 1;
        pBucket.visitors.add(s.visitorId);
      }
    }
  }

  // Fallback for 'all' range: include visitor docs that may not have sessions in bounded query
  if (filter.preset === 'all') {
    for (const v of visitorDocs) {
      if (v.firstDayKey >= startDay && v.firstDayKey <= endDay) {
        getOrInitAgg(v.visitorId);
      }
    }
  }

  const rangeUniqueVisitors = rangeVisitorAggMap.size;
  const rangeSessions = rangeSessionsList.length;

  let returningVisitors = 0;
  let registeredUsers = 0;
  let activeRegisteredUsers = 0;

  for (const agg of rangeVisitorAggMap.values()) {
    if (agg.isReturning) returningVisitors += 1;
    if (agg.isRegistered) {
      registeredUsers += 1;
      if (agg.isActive) activeRegisteredUsers += 1;
    }
  }

  const newVisitors = Math.max(0, rangeUniqueVisitors - returningVisitors);
  const anonymousVisitors = Math.max(0, rangeUniqueVisitors - registeredUsers);
  const anonToRegisteredRatePct =
    rangeUniqueVisitors > 0
      ? Number(((registeredUsers / rangeUniqueVisitors) * 100).toFixed(1))
      : 0;
  const registeredToActiveRatePct =
    registeredUsers > 0
      ? Number(((activeRegisteredUsers / registeredUsers) * 100).toFixed(1))
      : 0;

  // Build daily time series for chart
  const chartStartDay =
    filter.preset === 'all'
      ? Array.from(dailyMap.keys()).sort()[0] || addDaysToDayKey(todayKey, -29)
      : startDay;
  const chartDayKeys = enumerateDayKeys(chartStartDay, endDay, filter.preset === 'custom' ? 90 : 45);
  const dailySeries: DailyTrafficPoint[] = chartDayKeys.map((dk) => {
    const b = dailyMap.get(dk);
    return {
      dayKey: dk,
      label: formatShortDayLabel(dk),
      uniqueVisitors: b ? b.uniqueVisitors.size : 0,
      sessions: b ? b.sessions : 0,
      newVisitors: b ? b.newVisitors.size : 0,
      returningVisitors: b ? b.returningVisitors.size : 0,
      registeredUsers: b ? b.registeredUsers.size : 0,
    };
  });

  // Sort Traffic Sources
  const trafficSources: TrafficSourceBreakdownItem[] = Array.from(sourceAggMap.values())
    .map((item) => ({
      sourceLabel: item.sourceLabel,
      channelType: item.channelType,
      sessions: item.sessions,
      uniqueVisitors: item.visitors.size,
      registeredVisitors: item.registeredVisitors.size,
      sharePct:
        rangeSessions > 0 ? Number(((item.sessions / rangeSessions) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.uniqueVisitors - a.uniqueVisitors || b.sessions - a.sessions);

  // Sort Campaigns
  const campaigns: CampaignPerformanceItem[] = Array.from(campaignAggMap.values())
    .map((item) => ({
      campaignKey: item.campaignKey,
      utmCampaign: item.utmCampaign,
      utmSource: item.utmSource,
      utmMedium: item.utmMedium,
      refCode: item.refCode,
      sessions: item.sessions,
      uniqueVisitors: item.visitors.size,
      registeredVisitors: item.registeredVisitors.size,
      videoPlays: item.videoPlays.size,
      conversionRatePct:
        item.visitors.size > 0
          ? Number(((item.registeredVisitors.size / item.visitors.size) * 100).toFixed(1))
          : 0,
    }))
    .sort((a, b) => b.uniqueVisitors - a.uniqueVisitors || b.sessions - a.sessions);

  // Sort Popular Pages
  const popularPages: PageActivityItem[] = (Object.keys(PAGE_ACTIVITY_LABELS) as AnalyticsPageKey[])
    .map((pageKey) => {
      const p = pageAggMap.get(pageKey)!;
      return {
        pageKey,
        label: PAGE_ACTIVITY_LABELS[pageKey],
        uniqueVisitors: p.visitors.size,
        sessions: p.sessions,
        sharePct:
          rangeSessions > 0 ? Number(((p.sessions / rangeSessions) * 100).toFixed(1)) : 0,
      };
    })
    .sort((a, b) => b.sessions - a.sessions || b.uniqueVisitors - a.uniqueVisitors);

  // Build Conversion Funnel Steps in logical order
  const orderedConversions: AnalyticsConversionKey[] = [
    'visit',
    'video_play',
    'coin_claim',
    'registration',
    'creator_follow',
    'watch_room_create',
    'watch_room_join',
  ];

  const conversions: ConversionStepItem[] = orderedConversions.map((convKey) => {
    let uniqueCount = 0;
    for (const agg of rangeVisitorAggMap.values()) {
      if (agg.conversions.has(convKey)) uniqueCount += 1;
    }
    const sessionsCount =
      convKey === 'visit'
        ? rangeSessions
        : conversionSessionCounts.get(convKey) || 0;
    return {
      key: convKey,
      label: CONVERSION_STEP_LABELS[convKey],
      uniqueVisitors: uniqueCount,
      sessions: sessionsCount,
      rateFromVisitPct:
        rangeUniqueVisitors > 0
          ? Number(((uniqueCount / rangeUniqueVisitors) * 100).toFixed(1))
          : 0,
    };
  });

  // Device breakdown
  const totalDevices = deviceCounts.mobile + deviceCounts.desktop + deviceCounts.tablet;
  const deviceBreakdown: TrafficInsightsDashboardData['deviceBreakdown'] = (
    [
      { deviceType: 'mobile' as const, label: 'Mobile' },
      { deviceType: 'desktop' as const, label: 'Desktop' },
      { deviceType: 'tablet' as const, label: 'Tablet' },
    ]
  ).map((d) => ({
    ...d,
    sessions: deviceCounts[d.deviceType],
    sharePct:
      totalDevices > 0
        ? Number(((deviceCounts[d.deviceType] / totalDevices) * 100).toFixed(1))
        : 0,
  }));

  // Live Watch Rooms snapshot (real Firestore docs from lobbies & paid_custom_rooms)
  const isOpenRoom = (r: Record<string, unknown>) =>
    r.status === 'waiting' || r.status === 'playing' || r.status === 'active' || !r.status;
  const openLobbies = lobbyDocs.filter(isOpenRoom);
  const openPaid = paidRoomDocs.filter(isOpenRoom);
  const allOpenRooms = [...openLobbies, ...openPaid];

  const livePublicRoomsCount = allOpenRooms.filter((r) => r.isPublic !== false).length;
  const livePrivateRoomsCount = allOpenRooms.filter((r) => r.isPublic === false).length;
  const activeViewersInRooms = allOpenRooms.reduce((sum, r) => {
    const v = typeof r.viewerCount === 'number' && Number.isFinite(r.viewerCount) ? r.viewerCount : 1;
    return sum + Math.max(1, Math.floor(v));
  }, 0);

  return {
    generatedAtMs: Date.now(),
    rangeStartDay: startDay,
    rangeEndDay: endDay,
    todayVisitors: todayVisitorIds.size,
    last7DaysVisitors: last7VisitorIds.size,
    last30DaysVisitors: last30VisitorIds.size,
    totalUniqueVisitors: totalVisitorIds.size,
    totalSessions: Math.max(
      sessionDocs.length,
      visitorDocs.reduce((acc, v) => acc + (v.sessionCount || 1), 0)
    ),
    rangeUniqueVisitors,
    rangeSessions,
    returningVisitors,
    newVisitors,
    registeredUsers,
    anonymousVisitors,
    activeRegisteredUsers,
    anonToRegisteredRatePct,
    registeredToActiveRatePct,
    dailySeries,
    trafficSources,
    campaigns,
    topCampaign: campaigns[0] || null,
    popularPages,
    conversions,
    deviceBreakdown,
    watchRoomStats: {
      roomsCreatedInRange,
      roomsJoinedInRange,
      liveFreeRoomsCount: openLobbies.length,
      livePaidRoomsCount: openPaid.length,
      livePublicRoomsCount,
      livePrivateRoomsCount,
      activeViewersInRooms,
    },
  };
}
