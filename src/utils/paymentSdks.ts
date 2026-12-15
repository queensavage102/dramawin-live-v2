import { PAYPAL_CLIENT_ID } from '../constants';

export interface PaystackSetupOptions {
  key: string;
  email: string;
  amount: number;
  currency: string;
  ref?: string;
  metadata?: Record<string, unknown>;
  callback?: (response: { reference?: string; trxref?: string; status?: string }) => void;
  onClose?: () => void;
}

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
    PaystackPop?: {
      setup: (options: PaystackSetupOptions) => {
        openIframe: () => void;
      };
    };
    paypal?: {
      Buttons?: (config: PayPalButtonsConfig) => PayPalButtonsInstance;
      HostedButtons?: (config: PayPalHostedButtonsConfig) => PayPalHostedButtonsInstance;
    };
  }
}

export function ensurePaystackInlineLoaded(): Promise<NonNullable<Window['PaystackPop']>> {
  if (typeof window !== 'undefined' && window.PaystackPop) {
    return Promise.resolve(window.PaystackPop);
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="js.paystack.co/v1/inline.js"]'
    );
    const timeoutId = window.setTimeout(() => {
      reject(new Error('Paystack checkout timed out. Please check your connection and retry.'));
    }, 10000);

    const handleReady = () => {
      if (window.PaystackPop) {
        window.clearTimeout(timeoutId);
        resolve(window.PaystackPop);
      } else {
        window.clearTimeout(timeoutId);
        reject(new Error('Paystack checkout could not initialize in this browser.'));
      }
    };

    if (existing) {
      if (window.PaystackPop) {
        window.clearTimeout(timeoutId);
        resolve(window.PaystackPop);
        return;
      }
      existing.addEventListener('load', handleReady, { once: true });
      existing.addEventListener(
        'error',
        () => {
          window.clearTimeout(timeoutId);
          reject(new Error('Failed to load Paystack checkout script.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://js.paystack.co/v1/inline.js';
    script.async = true;
    script.onload = handleReady;
    script.onerror = () => {
      window.clearTimeout(timeoutId);
      reject(new Error('Failed to load Paystack checkout script.'));
    };
    document.head.appendChild(script);
  });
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
  const targetSrc =
    'https://www.paypal.com/sdk/js?client-id=BAAGnEpDoMjGo6cuzqPP7DWiqEt_tepxcCSWVX6zU5E_0xQo_5W9HJN3U10DZ47P6Y9jhnYYfRzxWMnQk&components=hosted-buttons&disable-funding=venmo&currency=USD';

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
      reject(new Error(`PayPal SDK timed out after 15s. Failed URL: ${targetSrc}`));
    }, 15000);

    const handleReady = () => {
      window.clearTimeout(timeoutId);
      if (window.paypal?.HostedButtons || window.paypal?.Buttons) {
        resolve(window.paypal);
      } else {
        reject(new Error(`PayPal SDK loaded, but window.paypal.HostedButtons unavailable. URL: ${targetSrc}`));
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
          reject(new PayPalScriptLoadError(`PayPal SDK script failed to load. Failed URL: ${targetSrc}`));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = targetSrc;
    script.setAttribute('data-sdk-integration-source', 'button-factory');
    script.async = true;
    script.onload = handleReady;
    script.onerror = () => {
      window.clearTimeout(timeoutId);
      script.remove();
      reject(new PayPalScriptLoadError(`PayPal SDK script failed to load. Failed URL: ${targetSrc}`));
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
      reject(new Error(`PayPal SDK timed out after 15s. Failed URL: ${targetSrc}`));
    }, 15000);

    const handleReady = () => {
      window.clearTimeout(timeoutId);
      if (window.paypal?.Buttons) {
        resolve(window.paypal);
      } else {
        reject(new Error(`PayPal SDK loaded, but window.paypal.Buttons unavailable. URL: ${targetSrc}`));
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
          reject(new PayPalScriptLoadError(`PayPal SDK script failed to load. Failed URL: ${targetSrc}`));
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
      reject(new PayPalScriptLoadError(`PayPal SDK script failed to load. Failed URL: ${targetSrc}`));
    };
    document.head.appendChild(script);
  });
}

