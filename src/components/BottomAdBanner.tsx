import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';

interface BottomAdBannerProps {
  embeddedHtml?: string;
  className?: string;
}

export const BottomAdBanner: React.FC<BottomAdBannerProps> = ({
  embeddedHtml,
  className = '',
}) => {
  const [dismissed, setDismissed] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const adSlotRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!embeddedHtml || dismissed) return;
    try {
      if (adSlotRef.current) {
        adSlotRef.current.innerHTML = '';
        const range = document.createRange();
        range.selectNode(adSlotRef.current);
        const fragment = range.createContextualFragment(embeddedHtml);
        adSlotRef.current.appendChild(fragment);
      }
    } catch {
      // Fail silently if blocked by ad-blocker or CSP
      setIsBlocked(true);
    }
  }, [embeddedHtml, dismissed]);

  if (dismissed || isBlocked) return null;

  return (
    <div
      role="region"
      aria-label="Advertisement Banner"
      className={`relative w-full h-[52px] min-h-[52px] max-h-[52px] flex items-center justify-center bg-[#1A070D] shrink-0 px-3 overflow-hidden select-none pointer-events-auto z-20 ${className}`}
    >
      <div className="w-full max-w-[340px] h-[42px] max-h-[42px] rounded-xl bg-[#260A13] border border-[#5C1D2E]/50 px-3 flex items-center justify-center gap-2 text-center overflow-hidden shrink-0">
        {embeddedHtml ? (
          <div
            ref={adSlotRef}
            className="w-full h-full flex items-center justify-center overflow-hidden"
          />
        ) : (
          <>
            <Sparkles className="w-3.5 h-3.5 text-rose-300 shrink-0" />
            <span className="text-[11px] font-bold tracking-tight text-[#FDA4AF] truncate">
              Watch Party Live · Host VIP rooms with PayPal
            </span>
          </>
        )}
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setDismissed(true);
        }}
        aria-label="Close banner"
        title="Hide banner"
        className="absolute top-1.5 right-1.5 z-30 w-5 h-5 rounded-full bg-black/75 hover:bg-black border border-white/20 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer transition active:scale-90"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );
};
