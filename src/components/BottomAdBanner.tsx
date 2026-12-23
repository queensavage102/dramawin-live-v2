import React, { useState } from 'react';
import { Sparkles, X } from 'lucide-react';

export const BottomAdBanner: React.FC = () => {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div className="relative w-full h-[52px] min-h-[52px] flex items-center justify-center bg-[#09090b] shrink-0 px-3">
      <div className="w-full max-w-[340px] h-[42px] rounded-xl bg-gradient-to-r from-[#141022] via-[#1B150A] to-[#141022] border border-amber-400/25 px-3 flex items-center justify-center gap-2 text-center overflow-hidden">
        <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
        <span className="text-[11px] font-bold tracking-tight text-[#FCE7A2] truncate">
          Watch Party Live · Host VIP rooms with PayPal
        </span>
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setDismissed(true);
        }}
        aria-label="Close banner"
        title="Hide banner"
        className="absolute top-0.5 right-1 z-10 w-5 h-5 rounded-full bg-black/75 hover:bg-black border border-white/20 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer transition"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );
};
