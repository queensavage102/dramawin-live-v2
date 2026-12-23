import { PAYPAL_CLIENT_ID } from '../constants';

export interface PayPalButtonsInstance {
  render: (container: HTMLElement) => Promise<void>;
  close?: () => Promise<void>;
}

export interface PayPalButtonsConfig {
  style?: {
    layout?: 'vertical' | 'horizontal';
    color?: 'gold' | 'blue' | 'silver' | 'white' | 'black';
    shape?: 'rect' | 'pill';
    label?: 'paypal' | 'checkout' | 'buynow' | 'pay';
    height?: number;
    tagline?: boolean;
  };
  createOrder: (
    data: Record<string, unknown>,
    actions: {
      order: {
        create: (payload: {
          intent: 'CAPTURE';
          purchase_units: Array<{
            description?: string;
            custom_id?: string;
            amount: {
              currency_code: 'USD';
              value: string;
            };
          }>;
        }) => Promise<string>;
      };
    }
  ) => Promise<string>;
  onApprove: (
    data: { orderID?: string },
    actions: {
      order?: {
        capture: () => Promise<{ id?: string; status?: string }>;
      };
    }
  ) => Promise<void>;
  onCancel?: () => void;
  onError?: (err: unknown) => void;
}

export interface PayPalHostedButtonsInstance {
  render: (container: HTMLElement | string) => Promise<void>;
  close?: () => Promise<void>;
}

export interface PayPalHostedButtonsConfig {
  hostedButtonId: string;
}

declare global {
  interface Window {
    paypal?: {
      Buttons?: (config: PayPalButtonsConfig) => PayPalButtonsInstance;
      HostedButtons?: (config: PayPalHostedButtonsConfig) => PayPalHostedButtonsInstance;
    };
  }
}

export class PayPalScriptLoadError extends Error {
  isScriptLoadError = true;
  constructor(message: string) {
    super(message);
    this.name = 'PayPalScriptLoadError';
  }
}

export function resetPayPalSdk(): void {
  if (typeof document !== 'undefined') {
    const scripts = document.querySelectorAll<HTMLScriptElement>(
      'script[src*="paypal.com/sdk/js"]'
    );
    scripts.forEach((el) => el.remove());
  }
  if (typeof window !== 'undefined') {
    try {
      delete (window as unknown as { paypal?: unknown }).paypal;
    } catch {
      window.paypal = undefined;
    }
  }
}

export function ensurePayPalSdkLoaded(): Promise<NonNullable<Window['paypal']>> {
  const targetSrc = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(PAYPAL_CLIENT_ID)}&components=hosted-buttons&disable-funding=venmo&currency=USD`;

  if (typeof window !== 'undefined' && window.paypal?.HostedButtons) {
    const existingMatching = document.querySelector<HTMLScriptElement>(
      `script[src="${targetSrc}"]`
    );
    if (existingMatching) {
      return Promise.resolve(window.paypal);
    }
  }

  return new Promise((resolve, reject) => {
    const existingAny = document.querySelector<HTMLScriptElement>(
      'script[src*="paypal.com/sdk/js"]'
    );
    if (existingAny && existingAny.src !== targetSrc) {
      resetPayPalSdk();
    }

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="paypal.com/sdk/js"]'
    );

    const timeoutId = window.setTimeout(() => {
      const timedOutScript = document.querySelector<HTMLScriptElement>(
        `script[src="${targetSrc}"]`
      );
      if (timedOutScript && !window.paypal?.HostedButtons && !window.paypal?.Buttons) {
        timedOutScript.remove();
      }
      reject(
        new PayPalScriptLoadError(
          'Connection timed out while loading PayPal. Please check your connection and tap Retry.'
        )
      );
    }, 15000);

    const handleReady = () => {
      window.clearTimeout(timeoutId);
      if (window.paypal?.HostedButtons || window.paypal?.Buttons) {
        resolve(window.paypal);
      } else {
        resetPayPalSdk();
        reject(
          new PayPalScriptLoadError(
            'PayPal checkout could not initialize right now. Please tap Retry.'
          )
        );
      }
    };

    if (existing) {
      if (window.paypal?.HostedButtons || window.paypal?.Buttons) {
        window.clearTimeout(timeoutId);
        resolve(window.paypal);
        return;
      }
      existing.addEventListener('load', handleReady, { once: true });
      existing.addEventListener(
        'error',
        () => {
          window.clearTimeout(timeoutId);
          existing.remove();
          reject(
            new PayPalScriptLoadError(
              'Unable to load PayPal checkout. Please check your connection and tap Retry.'
            )
          );
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = targetSrc;
    script.async = true;
    script.onload = handleReady;
    script.onerror = () => {
      window.clearTimeout(timeoutId);
      script.remove();
      reject(
        new PayPalScriptLoadError(
          'Unable to load PayPal checkout. Please check your connection and tap Retry.'
        )
      );
    };
    document.head.appendChild(script);
  });
}

export function ensurePayPalButtonsSdkLoaded(): Promise<NonNullable<Window['paypal']>> {
  const targetSrc = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(PAYPAL_CLIENT_ID)}&currency=USD&intent=capture`;

  if (typeof window !== 'undefined' && window.paypal?.Buttons) {
    const existingMatching = document.querySelector<HTMLScriptElement>(
      `script[src="${targetSrc}"]`
    );
    if (existingMatching) {
      return Promise.resolve(window.paypal);
    }
  }

  return new Promise((resolve, reject) => {
    const existingAny = document.querySelector<HTMLScriptElement>(
      'script[src*="paypal.com/sdk/js"]'
    );
    if (existingAny && existingAny.src !== targetSrc) {
      resetPayPalSdk();
    }

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="paypal.com/sdk/js"]'
    );

    const timeoutId = window.setTimeout(() => {
      const timedOutScript = document.querySelector<HTMLScriptElement>(
        `script[src="${targetSrc}"]`
      );
      if (timedOutScript && !window.paypal?.Buttons) {
        timedOutScript.remove();
      }
      reject(
        new PayPalScriptLoadError(
          'Connection timed out while loading PayPal. Please check your connection and tap Retry.'
        )
      );
    }, 15000);

    const handleReady = () => {
      window.clearTimeout(timeoutId);
      if (window.paypal?.Buttons) {
        resolve(window.paypal);
      } else {
        resetPayPalSdk();
        reject(
          new PayPalScriptLoadError(
            'PayPal checkout could not initialize right now. Please tap Retry.'
          )
        );
      }
    };

    if (existing) {
      if (window.paypal?.Buttons) {
        window.clearTimeout(timeoutId);
        resolve(window.paypal);
        return;
      }
      existing.addEventListener('load', handleReady, { once: true });
      existing.addEventListener(
        'error',
        () => {
          window.clearTimeout(timeoutId);
          existing.remove();
          reject(
            new PayPalScriptLoadError(
              'Unable to load PayPal checkout. Please check your connection and tap Retry.'
            )
          );
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = targetSrc;
    script.async = true;
    script.onload = handleReady;
    script.onerror = () => {
      window.clearTimeout(timeoutId);
      script.remove();
      reject(
        new PayPalScriptLoadError(
          'Unable to load PayPal checkout. Please check your connection and tap Retry.'
        )
      );
    };
    document.head.appendChild(script);
  });
}
