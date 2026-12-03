import React from 'react';

interface BrandWatermarkOverlayProps {
  topClassName?: string;
}

export const BrandWatermarkOverlay: React.FC<BrandWatermarkOverlayProps> = ({
  topClassName = 'top-[max(4rem,calc(env(safe-area-inset-top)+3.25rem))]',
}) => {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none z-20 absolute ${topClassName} left-4 sm:left-6`}
    >
      <span className="font-sans opacity-45 text-[11px] sm:text-xs font-semibold tracking-[0.14em] uppercase text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] whitespace-nowrap">
        DRAMA WIN • WATCHDRAMAWIN.XYZ
      </span>
    </div>
  );
};
