/**
 * Which organization is this browser talking to, before it has a token?
 *
 * ── The problem ─────────────────────────────────────────────────────────────
 * `GET /api/me/context` needs a token, and the token's `orgId` claim is what
 * tells the server which tenant a request belongs to. That covers everything
 * after login. It does not cover the login screen itself, which has to be
 * painted in the institute's colours before the credential exists.
 *
 * ── The rule this file exists to keep ───────────────────────────────────────
 * The hint is never compiled in. One build serves every organization; a
 * `NEXT_PUBLIC_ORG` baked at build time would quietly turn that into one build
 * per tenant, which is the thing this phase is meant to eliminate.
 *
 * So the hint is only ever LEARNED at runtime, from two runtime sources, in
 * descending authority:
 *
 *   1. `?org=<slug>` — explicit: an institute's own sign-in link, and how the
 *      end-to-end suite drives two tenants through one deployment without DNS
 *      for either.
 *   2. nothing, and the server falls back to the request's Host, which is the
 *      production path and needs no client involvement at all.
 *
 * ── Held for the TAB, not the browser ───────────────────────────────────────
 * The hint from a link is kept in sessionStorage, so it survives the clicks
 * away from the URL that carried it (landing → sign-in) and a refresh — and
 * nothing longer. It used to live in localStorage, where it also remembered
 * the last signed-in account's organization; after that session ended, the
 * sign-in screen still wore the previous person's institute — its name, logo
 * and colours — for whoever used the browser next. Signing out and a session
 * ending both clear sessionStorage, so no hint outlives the session or tab
 * that learned it. An older build's localStorage copy is never read, and is
 * removed on sign-out (session.ts SESSION_KEYS).
 *
 * It is a ROUTING hint and grants nothing. The server treats it as a lookup
 * key, rejects it outright when it disagrees with a signed token, and
 * re-derives the organization from the claim on every authenticated request —
 * and the client sends it only when there is no token (api.ts).
 */

const STORAGE_KEY = 'orgHint';

function tabStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function rememberOrgHint(slugOrId: string | null | undefined): void {
  const store = tabStorage();
  if (!store) return;
  try {
    if (slugOrId) store.setItem(STORAGE_KEY, String(slugOrId));
    else store.removeItem(STORAGE_KEY);
  } catch {
    // Private-mode storage refusal. The Host still resolves in production.
  }
}

export function getOrgHint(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const fromQuery = new URLSearchParams(window.location.search).get('org');
    if (fromQuery && fromQuery.trim()) {
      // Kept for this tab, so the hint survives the navigation away from the
      // URL that carried it — otherwise branding would vanish on the first click.
      rememberOrgHint(fromQuery.trim());
      return fromQuery.trim();
    }
    return tabStorage()?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

/** Cleared on logout: the next person at this browser may be a different tenant. */
export function forgetOrgHint(): void {
  rememberOrgHint(null);
  try {
    // A copy an older build kept for the whole browser.
    if (typeof window !== 'undefined') window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // storage refused — nothing to forget
  }
}
