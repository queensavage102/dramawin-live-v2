export interface YTPlayerInstance {
  loadVideoById?: (
    videoIdOrOptions: string | { videoId: string; startSeconds?: number; endSeconds?: number },
    startSeconds?: number
  ) => void;
  cueVideoById?: (
    videoIdOrOptions: string | { videoId: string; startSeconds?: number; endSeconds?: number },
    startSeconds?: number
  ) => void;
  playVideo?: () => void;
  pauseVideo?: () => void;
  seekTo?: (seconds: number, allowSeekAhead?: boolean) => void;
  mute?: () => void;
  unMute?: () => void;
  isMuted?: () => boolean;
  setVolume?: (volume: number) => void;
  setPlaybackRate?: (suggestedRate: number) => void;
  getCurrentTime?: () => number;
  getDuration?: () => number;
  getPlayerState?: () => number;
  getIframe?: () => HTMLIFrameElement;
  destroy?: () => void;
  unloadModule?: (moduleName: string) => void;
}

interface YTPlayerOptions {
  host?: string;
  width?: string | number;
  height?: string | number;
  videoId?: string;
  playerVars?: Record<string, string | number>;
  events?: {
    onReady?: (event: { target: YTPlayerInstance }) => void;
    onStateChange?: (event: { target: YTPlayerInstance; data: number }) => void;
    onError?: (event: { target: YTPlayerInstance; data: number }) => void;
  };
}

interface YTGlobal {
  Player?: new (
    element: HTMLElement | string,
    options: YTPlayerOptions
  ) => YTPlayerInstance;
  PlayerState?: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoadPromise: Promise<YTGlobal | null> | null = null;
const readyWaiters: Array<(yt: YTGlobal | null) => void> = [];

export function ensureYouTubeIframeApi(): Promise<YTGlobal | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }
  if (apiLoadPromise) {
    return apiLoadPromise;
  }

  apiLoadPromise = new Promise<YTGlobal | null>((resolve) => {
    readyWaiters.push(resolve);

    const flushWaiters = () => {
      const yt = window.YT && typeof window.YT.Player === 'function' ? window.YT : null;
      while (readyWaiters.length > 0) {
        const cb = readyWaiters.shift();
        if (cb) cb(yt);
      }
    };

    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      try {
        if (typeof prevCallback === 'function') {
          prevCallback();
        }
      } catch {
        // Ignore downstream callback errors
      }
      flushWaiters();
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src*="youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => {
        flushWaiters();
      };
      const firstScript = document.getElementsByTagName('script')[0];
      if (firstScript?.parentNode) {
        firstScript.parentNode.insertBefore(tag, firstScript);
      } else {
        document.head.appendChild(tag);
      }
    }

    // Poll briefly in case API script finished before onYouTubeIframeAPIReady was hooked
    const startedAt = Date.now();
    const pollTimer = window.setInterval(() => {
      if (window.YT && typeof window.YT.Player === 'function') {
        window.clearInterval(pollTimer);
        flushWaiters();
      } else if (Date.now() - startedAt > 12000) {
        window.clearInterval(pollTimer);
        flushWaiters();
      }
    }, 250);
  });

  return apiLoadPromise;
}

export interface AttachYouTubePlayerHandlers {
  onReady?: (player: YTPlayerInstance) => void;
  onStateChange?: (state: number, player: YTPlayerInstance) => void;
  onError?: (errorCode: number, player: YTPlayerInstance) => void;
}

export interface CreateYouTubePlayerOptions extends AttachYouTubePlayerHandlers {
  videoId: string;
  title?: string;
  startSeconds?: number;
  autoplay?: boolean;
  muted?: boolean;
  allow?: string;
}

function forceDisableCaptions(target?: YTPlayerInstance | null) {
  try {
    if (target && typeof target.unloadModule === 'function') {
      target.unloadModule('captions');
      target.unloadModule('cc');
    }
  } catch {}
}

export function createYouTubeIframeApiPlayer(
  containerEl: HTMLElement | null,
  options: CreateYouTubePlayerOptions
): () => void {
  if (!containerEl || typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  let disposed = false;
  let player: YTPlayerInstance | null = null;
  containerEl.innerHTML = '';
  const mountEl = document.createElement('div');
  mountEl.className = 'w-full h-full';
  containerEl.appendChild(mountEl);

  const originVal = window.location?.origin || 'https://watchdramawin.xyz';
  const startSec =
    typeof options.startSeconds === 'number' && Number.isFinite(options.startSeconds) && options.startSeconds >= 1
      ? Math.floor(options.startSeconds)
      : 0;

  void ensureYouTubeIframeApi().then((YT) => {
    if (disposed || !YT?.Player || !containerEl.isConnected || !mountEl.isConnected) return;
    try {
      player = new YT.Player(mountEl, {
        host: 'https://www.youtube-nocookie.com',
        width: '100%',
        height: '100%',
        videoId: options.videoId,
        playerVars: {
          enablejsapi: 1,
          controls: 0,
          rel: 0,
          modestbranding: 1,
          iv_load_policy: 3,
          cc_load_policy: 0,
          loop: 0,
          playsinline: 1,
          origin: originVal,
          autoplay: options.autoplay ? 1 : 0,
          mute: options.muted ? 1 : 0,
          ...(startSec > 0 ? { start: startSec } : {}),
        },
        events: {
          onReady: (ev) => {
            if (disposed) return;
            forceDisableCaptions(ev.target);
            try {
              const iframeEl = ev.target.getIframe?.();
              if (iframeEl) {
                iframeEl.className =
                  'pointer-events-none w-full h-full border-0 block bg-black transform-gpu';
                if (options.title) iframeEl.title = options.title;
                if (options.allow) iframeEl.setAttribute('allow', options.allow);
                iframeEl.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
                iframeEl.setAttribute('allowfullscreen', '');
              }
            } catch {
              // Ignore non-critical iframe styling errors
            }
            options.onReady?.(ev.target);
          },
          onStateChange: (ev) => {
            if (disposed) return;
            forceDisableCaptions(ev.target);
            options.onStateChange?.(ev.data, ev.target);
          },
          onError: (ev) => {
            if (!disposed) options.onError?.(Number(ev.data), ev.target);
          },
        },
      });
    } catch {
      // If YT.Player construction throws, trigger error handler so caller can recover
      if (!disposed) {
        options.onError?.(2, {});
      }
    }
  });

  return () => {
    disposed = true;
    try {
      if (player && typeof player.destroy === 'function') {
        player.destroy();
      }
    } catch {
      // Ignore cleanup errors during unmount
    }
    player = null;
    try {
      containerEl.innerHTML = '';
    } catch {
      // Ignore DOM cleanup errors
    }
  };
}

export function attachYouTubeIframeApiPlayer(
  iframe: HTMLIFrameElement | null,
  handlers: AttachYouTubePlayerHandlers
): () => void {
  if (!iframe || typeof window === 'undefined') {
    return () => {};
  }

  let disposed = false;
  let player: YTPlayerInstance | null = null;

  void ensureYouTubeIframeApi().then((YT) => {
    if (disposed || !YT?.Player || !iframe.isConnected) return;
    try {
      player = new YT.Player(iframe, {
        events: {
          onReady: (ev) => {
            if (disposed) return;
            forceDisableCaptions(ev.target);
            handlers.onReady?.(ev.target);
          },
          onStateChange: (ev) => {
            if (disposed) return;
            forceDisableCaptions(ev.target);
            handlers.onStateChange?.(ev.data, ev.target);
          },
          onError: (ev) => {
            if (!disposed) handlers.onError?.(Number(ev.data), ev.target);
          },
        },
      });
    } catch {
      // Fall back to postMessage bridge already wired on the iframe
    }
  });

  return () => {
    disposed = true;
    try {
      // Only call destroy if the iframe node is still in DOM (YT.Player throws if parent is gone)
      if (player && typeof player.destroy === 'function' && iframe.isConnected) {
        player.destroy();
      }
    } catch {
      // Ignore cleanup errors during rapid route/episode switching
    }
    player = null;
  };
}

export function getYouTubePlayerTime(player: YTPlayerInstance | null | undefined): number | null {
  try {
    if (!player || typeof player.getCurrentTime !== 'function') return null;
    const t = player.getCurrentTime();
    return typeof t === 'number' && Number.isFinite(t) ? t : null;
  } catch {
    return null;
  }
}

export function getYouTubePlayerDuration(player: YTPlayerInstance | null | undefined): number | null {
  try {
    if (!player || typeof player.getDuration !== 'function') return null;
    const d = player.getDuration();
    return typeof d === 'number' && Number.isFinite(d) && d > 0 ? d : null;
  } catch {
    return null;
  }
}
