/**
 * Cashfree's browser SDK, loaded only when someone is about to pay. Cashfree
 * asks that cashfree.js is always loaded from its CDN (never bundled), so it is
 * injected here; the Content-Security-Policy allows sdk.cashfree.com and
 * Cashfree's checkout frames (src/lib/csp.ts).
 *
 * This file never decides that anything is paid. It opens a checkout with a
 * session the server created; the server then asks Cashfree itself.
 */

type Mode = 'sandbox' | 'production';

interface CashfreeInstance {
  checkout(opts: { paymentSessionId: string; redirectTarget?: string }): Promise<{ error?: { message?: string }; redirect?: boolean; paymentDetails?: unknown }>;
  subscriptionsCheckout(opts: { subsSessionId: string; redirectTarget?: string }): Promise<{ error?: { message?: string } } | undefined>;
}

declare global {
  interface Window {
    Cashfree?: (opts: { mode: Mode }) => CashfreeInstance;
  }
}

const SDK = 'https://sdk.cashfree.com/js/v3/cashfree.js';
let loading: Promise<NonNullable<Window['Cashfree']>> | null = null;

export function loadCashfree(environment: Mode): Promise<CashfreeInstance> {
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      if (window.Cashfree) return resolve(window.Cashfree);
      const script = document.createElement('script');
      script.src = SDK;
      script.async = true;
      script.onload = () => (window.Cashfree ? resolve(window.Cashfree) : reject(new Error('The payment page did not load.')));
      script.onerror = () => {
        loading = null;
        reject(new Error('The payment page could not be loaded. Check your connection and try again.'));
      };
      document.head.appendChild(script);
    });
  }
  return loading.then((Cashfree) => Cashfree({ mode: environment === 'production' ? 'production' : 'sandbox' }));
}

/** This page's address, with `{order_id}` for the server to fill in (a bank redirect comes back here). */
export function returnUrlWithOrder(param = 'payment'): string {
  const url = new URL(window.location.href);
  url.searchParams.delete(param);
  url.searchParams.delete('autopay');
  const base = url.toString();
  return `${base}${base.includes('?') ? '&' : '?'}${param}={order_id}`;
}
