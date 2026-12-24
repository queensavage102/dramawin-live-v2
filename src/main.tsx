import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import type { BeforeInstallPromptEvent } from './hooks/usePWAInstall';

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    const promptEvent = event as BeforeInstallPromptEvent;
    window.__deferredPrompt = promptEvent;
    window.__dramawinInstallPrompt = promptEvent;
    window.dispatchEvent(new Event('dramawin-pwa-prompt-ready'));
  });

  window.addEventListener('appinstalled', () => {
    window.__deferredPrompt = null;
    window.__dramawinInstallPrompt = null;
    window.dispatchEvent(new Event('dramawin-pwa-installed'));
  });

  if ('serviceWorker' in navigator) {
    const registerSW = () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((registration) => {
          void registration.update().catch(() => {});
        })
        .catch(() => {
          // Ignore service worker registration errors
        });
    };

    if (document.readyState === 'complete') {
      registerSW();
    } else {
      window.addEventListener('load', registerSW, { once: true });
    }
  }
}

createRoot(document.getElementById('root')!).render(<App />);
