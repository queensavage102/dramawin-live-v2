import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

async function copyCurrentUrl(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (window.navigator.clipboard?.writeText) {
    await window.navigator.clipboard.writeText(window.location.href);
    return;
  }
  const el = document.createElement('textarea');
  el.value = window.location.href;
  el.setAttribute('readonly', '');
  el.className = 'sr-only';
  document.body.appendChild(el);
  el.select();
  document.execCommand('copy');
  document.body.removeChild(el);
}

const IOSInstallSteps: React.FC = () => (
  <ol className="space-y-2 text-xs text-zinc-100">
    <li className="flex items-center gap-3 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 p-3">
      <div className="w-9 h-9 rounded-lg bg-[#2E0D17] border border-[#E11D48]/50 flex items-center justify-center shrink-0">
        <Share className="w-4 h-4 text-[#FDA4AF]" />
      </div>
      <span className="leading-relaxed">
        <strong className="text-[#FDA4AF]">1. Tap the Share button (⍗)</strong> at the bottom of Safari.
      </span>
    </li>
    <li className="flex items-center gap-3 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 p-3">
      <div className="w-9 h-9 rounded-lg bg-[#2E0D17] border border-[#E11D48]/50 flex items-center justify-center shrink-0">
        <PlusSquare className="w-4 h-4 text-[#FDA4AF]" />
      </div>
      <span className="leading-relaxed">
        <strong className="text-[#FDA4AF]">2. Tap &ldquo;Add to Home Screen&rdquo; (+)</strong>.
      </span>
    </li>
  </ol>
);

const AndroidBrowserInstallSteps: React.FC = () => (
  <ol className="space-y-2 text-xs text-zinc-100">
    <li className="flex items-center gap-3 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 p-3">
      <div className="w-9 h-9 rounded-lg bg-[#2E0D17] border border-[#E11D48]/50 flex items-center justify-center shrink-0">
        <MoreVertical className="w-4 h-4 text-[#FDA4AF]" />
      </div>
      <span className="leading-relaxed">
        <strong className="text-[#FDA4AF]">1. Tap your browser&apos;s ⋮ Menu icon</strong> in the top-right corner.
      </span>
    </li>
    <li className="flex items-center gap-3 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 p-3">
      <div className="w-9 h-9 rounded-lg bg-[#2E0D17] border border-[#E11D48]/50 flex items-center justify-center shrink-0">
        <PlusSquare className="w-4 h-4 text-[#FDA4AF]" />
      </div>
      <span className="leading-relaxed">
        <strong className="text-[#FDA4AF]">2. Tap &ldquo;Install app&rdquo; or &ldquo;Add to Home screen&rdquo;</strong>.
      </span>
    </li>
  </ol>
);

interface InstallAppModalProps {
  open: boolean;
  onClose: () => void;
}

export const InstallAppModal: React.FC<InstallAppModalProps> = ({ open, onClose }) => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isInAppBrowser,
    inIframe,
    install,
    openInExternalBrowser,
  } = usePWAInstall();
  const [installing, setInstalling] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const hasNativePrompt =
    Boolean(
      typeof window !== 'undefined' &&
        (window.__deferredPrompt || window.__dramawinInstallPrompt)
    ) || isInstallable;

  const handleTriggerNativeInstall = async () => {
    if (installing) return;
    setInstalling(true);
    try {
      const outcome = await install();
      if (outcome === 'accepted') {
        onClose();
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleCopy = async () => {
    try {
      await copyCurrentUrl();
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Ignore clipboard failures
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Install DramaWin App"
      onClick={onClose}
      style={{ zIndex: 2147483647 }}
      className="fixed inset-0 bg-[#0D0B0E]/85 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-[#240A12] border border-[#5C1D2E]/60 p-5 shadow-2xl shadow-black/80 space-y-4 text-zinc-100"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#E11D48] to-[#FF6B00] text-white flex items-center justify-center shrink-0 shadow-md shadow-[#E11D48]/30">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-display font-bold text-white leading-tight">
                Get the DramaWin App
              </h3>
              <p className="text-[11px] text-[#FDA4AF]/85">
                {isInstalled
                  ? 'Running in full-screen app mode'
                  : isIOS
                    ? 'iPhone & iPad Safari Guide'
                    : hasNativePrompt
                      ? 'One-tap install on your device'
                      : 'Add to Home Screen'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install guide"
            className="w-8 h-8 rounded-lg bg-[#2E0D17] border border-[#5C1D2E]/50 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isInstalled ? (
          <div className="rounded-xl bg-emerald-950/50 border border-emerald-500/45 px-3.5 py-3 flex items-center gap-2.5 text-emerald-200">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="text-xs font-bold">App Installed on Home Screen ✓</span>
          </div>
        ) : isIOS ? (
          <div className="space-y-3">
            {isInAppBrowser && (
              <div className="space-y-2">
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Open this page in <strong className="text-[#FDA4AF]">Safari</strong> first to add DramaWin to your Home Screen:
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={openInExternalBrowser}
                    className="min-h-[38px] px-3 rounded-xl bg-gradient-to-r from-[#E11D48] to-[#FF6B00] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Safari</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="min-h-[38px] px-3 rounded-xl bg-[#2E0D17] border border-[#5C1D2E]/50 text-[#FDA4AF] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
            <IOSInstallSteps />
          </div>
        ) : hasNativePrompt ? (
          <div className="space-y-3">
            <p className="text-xs text-zinc-300 leading-relaxed">
              Install DramaWin on your Home Screen for instant launch and full-screen viewing.
            </p>
            <button
              type="button"
              disabled={installing}
              onClick={() => void handleTriggerNativeInstall()}
              className="w-full min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#E11D48] to-[#FF6B00] hover:brightness-110 active:scale-[0.98] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{installing ? 'Opening Prompt...' : '📲 Install App / Add to Home Screen'}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {isInAppBrowser && (
              <div className="space-y-2">
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Open this page in <strong className="text-[#FDA4AF]">Chrome</strong> for one-tap installation:
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={openInExternalBrowser}
                    className="min-h-[38px] px-3 rounded-xl bg-gradient-to-r from-[#E11D48] to-[#FF6B00] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Chrome</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="min-h-[38px] px-3 rounded-xl bg-[#2E0D17] border border-[#5C1D2E]/50 text-[#FDA4AF] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
            <AndroidBrowserInstallSteps />
            {inIframe && (
              <p className="text-[11px] text-[#FDA4AF]/90 text-center bg-[#0D0B0E]/70 border border-[#5C1D2E]/40 rounded-lg px-3 py-1.5">
                1-tap install activates automatically on <strong className="text-white">watchdramawin.xyz</strong>
              </p>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[40px] rounded-xl bg-[#2E0D17] hover:bg-[#3A111D] border border-[#5C1D2E]/50 text-zinc-100 text-xs font-bold cursor-pointer transition"
        >
          {isInstalled ? 'Done' : 'Close'}
        </button>
      </div>
    </div>,
    document.body
  );
};

export const SettingsInstallAppCard: React.FC = () => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isInAppBrowser,
    inIframe,
    install,
    openInExternalBrowser,
  } = usePWAInstall();
  const [installing, setInstalling] = useState(false);
  const [guideExpanded, setGuideExpanded] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleInstallAction = async () => {
    if (installing) return;
    const nativePrompt =
      typeof window !== 'undefined'
        ? window.__deferredPrompt || window.__dramawinInstallPrompt
        : null;

    // On iOS or when no native prompt is available, expand the clean 2-step guide inline
    if (isIOS || (!nativePrompt && !isInstallable)) {
      setGuideExpanded((prev) => !prev);
      return;
    }

    setInstalling(true);
    try {
      const outcome = await install();
      if (outcome === 'unavailable') {
        setGuideExpanded(true);
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleCopy = async () => {
    try {
      await copyCurrentUrl();
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <section
      aria-labelledby="get-dramawin-app-heading"
      className="rounded-2xl border border-[#5C1D2E]/50 bg-gradient-to-br from-[#2E0D17] via-[#240A12] to-[#1C070E] p-4 space-y-3 shadow-xl shadow-black/40"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#E11D48] to-[#FF6B00] text-white flex items-center justify-center shrink-0 shadow-md shadow-[#E11D48]/30">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3
              id="get-dramawin-app-heading"
              className="text-sm font-display font-bold text-white leading-snug"
            >
              Get the DramaWin App
            </h3>
            <p className="text-[11px] text-zinc-300 mt-0.5 leading-snug">
              {isInstalled
                ? 'Launched directly from your Home Screen.'
                : 'Fast full-screen launch right from your Home Screen.'}
            </p>
          </div>
        </div>

        {isInstalled && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-950/80 border border-emerald-500/50 text-[10.5px] font-bold text-emerald-300 whitespace-nowrap shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Installed</span>
          </span>
        )}
      </div>

      {isInstalled ? (
        <div className="rounded-xl bg-emerald-950/45 border border-emerald-500/40 px-3.5 py-2.5 flex items-center gap-2 text-emerald-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-xs font-bold">App Installed on Home Screen ✓</span>
        </div>
      ) : (
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={installing}
            onClick={() => void handleInstallAction()}
            className="w-full min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#E11D48] to-[#FF6B00] hover:brightness-110 active:scale-[0.98] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shadow-md shadow-[#E11D48]/30 transition cursor-pointer"
          >
            <span>
              {installing
                ? 'Opening Install Prompt...'
                : '📲 Install App / Add to Home Screen'}
            </span>
            {!installing &&
              (guideExpanded ? (
                <ChevronUp className="w-4 h-4 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 shrink-0" />
              ))}
          </button>

          {guideExpanded && (
            <div className="space-y-2.5 pt-0.5">
              {isInAppBrowser && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={openInExternalBrowser}
                    className="flex-1 min-h-[36px] px-3 rounded-xl bg-[#E11D48] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{isIOS ? 'Open in Safari' : 'Open in Chrome'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="min-h-[36px] px-3 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-[#FDA4AF] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {copiedLink ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                  </button>
                </div>
              )}
              {isIOS ? <IOSInstallSteps /> : <AndroidBrowserInstallSteps />}
              {inIframe && !isIOS && (
                <p className="text-[11px] text-[#FDA4AF]/90 text-center bg-[#0D0B0E]/70 border border-[#5C1D2E]/40 rounded-lg px-3 py-1.5">
                  1-tap install activates automatically on <strong className="text-white">watchdramawin.xyz</strong>
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

interface InstallAppWidgetProps {
  storageKey?: string;
}

export const InstallAppWidget: React.FC<InstallAppWidgetProps> = ({
  storageKey = 'dramawin_install_home_dismissed_v1',
}) => {
  const { isInstallable, isInstalled, isIOS, isInAppBrowser, install } = usePWAInstall();

  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    try {
      return window.localStorage.getItem(storageKey) === 'true';
    } catch {
      return false;
    }
  });
  const [showModal, setShowModal] = useState(false);
  const [installing, setInstalling] = useState(false);

  if (isInstalled || dismissed) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(storageKey, 'true');
    } catch {
      // Ignore storage quota errors
    }
  };

  const hasNativePrompt =
    Boolean(
      typeof window !== 'undefined' &&
        (window.__deferredPrompt || window.__dramawinInstallPrompt)
    ) || isInstallable;

  const handleInstallClick = async () => {
    if (installing) return;
    const nativePrompt =
      typeof window !== 'undefined'
        ? window.__deferredPrompt || window.__dramawinInstallPrompt
        : null;

    if (nativePrompt || isInstallable) {
      setInstalling(true);
      try {
        const outcome = await install();
        if (outcome === 'accepted') {
          setShowModal(false);
        } else if (outcome === 'unavailable') {
          setShowModal(true);
        }
      } finally {
        setInstalling(false);
      }
      return;
    }

    setShowModal(true);
  };

  return (
    <>
      <div className="rounded-2xl bg-gradient-to-r from-[#240A12] via-[#240A12] to-[#280B14] border border-[#5C1D2E]/50 px-4 py-3.5 shadow-[0_8px_28px_rgba(225,29,72,0.12)]">
        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#0D0B0E] border border-[#E11D48]/60 flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(225,29,72,0.28)]">
              <Smartphone className="w-5 h-5 text-[#FDA4AF]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-display font-bold text-[#F1F5F9]">
                Get the DramaWin App
              </h3>
              <p className="text-[11px] text-zinc-400">
                {hasNativePrompt
                  ? 'Tap for 1-tap instant install.'
                  : isIOS
                    ? 'iPhone / iPad: Tap Share → Add to Home Screen.'
                    : isInAppBrowser
                      ? 'Open in Chrome or Safari to add to Home Screen.'
                      : 'Add to your Home Screen for fast full-screen viewing.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            <button
              type="button"
              disabled={installing}
              onClick={() => void handleInstallClick()}
              className="min-h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-[#E11D48] to-[#FF6B00] text-white font-semibold text-xs inline-flex items-center gap-1.5 shadow-[0_0_16px_rgba(225,29,72,0.35)] hover:brightness-110 active:scale-[0.98] disabled:opacity-70 transition-all cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{installing ? 'Opening...' : 'Install App'}</span>
            </button>

            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss Install DramaWin App prompt"
              className="min-h-[36px] min-w-[36px] rounded-xl border border-[#5C1D2E]/50 text-zinc-400 hover:text-white hover:bg-white/[0.06] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <InstallAppModal open={showModal} onClose={() => setShowModal(false)} />
    </>
  );
};
