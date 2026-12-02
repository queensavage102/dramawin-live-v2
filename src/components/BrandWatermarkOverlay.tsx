import React, { useEffect, useState } from 'react';

interface BrandWatermarkOverlayProps {
  topClassName?: string;
}

export const BrandWatermarkOverlay: React.FC<BrandWatermarkOverlayProps> = ({
  topClassName = 'top-[max(4rem,calc(env(safe-area-inset-top)+3.25rem))]',
}) => {
  const [alignRight, setAlignRight] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setAlignRight((prev) => !prev);
    }, 20_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none z-10 absolute ${topClassName} ${
        alignRight ? 'right-3.5 sm:right-5' : 'left-3.5 sm:left-5'
      } transition-all duration-700`}
    >
      <span className="opacity-35 text-[11px] font-bold tracking-widest uppercase text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
        DRAMA WIN • watchdramawin.xyz
      </span>
    </div>
  );
};
