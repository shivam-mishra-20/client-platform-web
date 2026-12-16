/**
 * The Content-Security-Policy, built per request with a fresh script nonce
 * (src/middleware.ts). Next reads the nonce from the request's CSP header and
 * puts it on every script it emits — its bootstrap and inline flight data —
 * so scripts need neither 'unsafe-inline' nor a host list:
 *
 *   scripts   'nonce-…' 'strict-dynamic': only scripts carrying this
 *             response's nonce, and what they load. An injected <script> or
 *             inline event handler (e.g. from rendered question HTML) has no
 *             nonce and does not run. 'unsafe-eval' only for the dev server.
 *   styles    this site, inline styles (Tailwind, framer-motion, toasts — style
 *             attributes cannot carry a nonce, so 'unsafe-inline' stays HERE)
 *             and the KaTeX stylesheet on cdn.jsdelivr.net; fonts the same.
 *   images    any https source: organization logos, question diagrams and
 *             YouTube thumbnails come from wherever they are stored. Plus
 *             data:/blob: previews and the API origins' /uploads.
 *   connect   this site, the API origins, and data:/blob: (an AI diagram is
 *             read from a data: URL before upload). Dev adds the HMR socket.
 *   frames    YouTube embeds (lesson previews), blob: PDF previews and this
 *             site's own app-design preview ('self', /design-preview).
 *   never     plugins (object-src), a foreign <base>, foreign form targets,
 *             and being framed by anyone (frame-ancestors).
 */
const isDev = process.env.NODE_ENV !== "production";

/** The scheme, host and port of a configured URL, or null. */
function originOf(value: string | undefined): string | null {
  if (!value || !value.trim()) return null;
  try {
    return new URL(value.trim()).origin;
  } catch {
    return null;
  }
}

/**
 * Every server the browser is told to call, from the same build-time variables
 * the application uses (lib/api.ts, QuestMlDashboard): both systems' APIs —
 * sign-in asks both — and the QuestMl service the legacy admin tools reach.
 */
const API_ORIGINS = Array.from(
  new Set(
    [
      originOf(process.env.NEXT_PUBLIC_API_BASE_URL) ?? (isDev ? "http://localhost:5000" : null),
      originOf(process.env.NEXT_PUBLIC_LEGACY_API_BASE_URL),
      originOf(process.env.NEXT_PUBLIC_QUESTML_URL) ?? "http://localhost:8200",
    ].filter((origin): origin is string => Boolean(origin)),
  ),
).join(" ");

/**
 * Cashfree's checkout, for an institute paying an invoice or setting up
 * auto-pay (Subscription & billing). Its SDK script is loaded by our own
 * nonced code ('strict-dynamic' covers it; the host is listed for browsers
 * without strict-dynamic), it talks to and frames *.cashfree.com, and a
 * redirect flow posts a form there.
 */
const CASHFREE = "https://sdk.cashfree.com https://*.cashfree.com";

export function contentSecurityPolicy(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://sdk.cashfree.com${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
    "font-src 'self' data: https://cdn.jsdelivr.net",
    `img-src 'self' data: blob: https: ${API_ORIGINS}`,
    `connect-src 'self' ${API_ORIGINS} ${CASHFREE} data: blob:${isDev ? " ws: wss:" : ""}`,
    `frame-src 'self' blob: https://www.youtube.com https://www.youtube-nocookie.com ${CASHFREE}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    `form-action 'self' ${CASHFREE}`,
    "frame-ancestors 'none'",
  ].join("; ");
}

/** A fresh nonce: 128 random bits, base64. */
export function newNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}
