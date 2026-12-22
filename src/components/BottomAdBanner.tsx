import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

export const BottomAdBanner: React.FC = () => {
  const adContainerRef = useRef<HTMLDivElement | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (dismissed) return;
    const container = adContainerRef.current;
    if (!container) return;

    container.innerHTML = '';

    const configScript = document.createElement('script');
    configScript.type = 'text/javascript';
    configScript.text = `
      atOptions = {
        'key' : 'ad841ac96a8c7900f78d4c0aef6fd6f5',
        'format' : 'iframe',
        'height' : 50,
        'width' : 320,
        'params' : {}
      };
    `;

    const adScript = document.createElement('script');
    adScript.type = 'text/javascript';
    adScript.src = 'https://bancadeltempoidea.org/22/ad841ac96a8c7900f78d4c0aef6fd6f5';
    adScript.async = true;

    container.appendChild(configScript);
    container.appendChild(adScript);

    return () => {
      container.innerHTML = '';
    };
  }, [dismissed]);

  if (dismissed) return null;

  return (
    <div className="relative w-full h-[52px] min-h-[52px] flex items-center justify-center bg-[#09090b] shrink-0">
      <div
        ref={adContainerRef}
        className="w-full max-w-[320px] h-[50px] mx-auto flex items-center justify-center bg-[#09090b] overflow-hidden shrink-0 [&_img]:max-w-full [&_img]:max-h-full [&_img]:object-contain"
      />
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setDismissed(true);
        }}
        aria-label="Close banner advertisement"
        title="Hide ad"
        className="absolute top-0.5 right-1 z-10 w-5 h-5 rounded-full bg-black/75 hover:bg-black border border-white/20 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer transition"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );
};
