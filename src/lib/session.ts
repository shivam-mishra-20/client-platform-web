/**
 * Which account this browser is signed in as — and against which SOURCE.
 *
 * ── Two sources, one application ────────────────────────────────────────────
 *   console   the organization system: central-be over `abhigyangurukul_console`.
 *             Every onboarded institute's accounts live here.
 *   legacy    the original system over `abhigyangurukul`, served by its own
 *             backend. Its accounts keep the screens they have always had.
 *
 * The source is decided once, at sign-in, by which backend accepted the
 * credentials (see loginResolver.ts), and remembered beside the token. Every
 * request afterwards goes to that source's API; nothing re-decides it.
 *
 * Pure storage helpers — no React — so the routing rules can be tested in Node.
 */

export type AccountSource = 'console' | 'legacy';

export const SOURCE_KEY = 'accountSource';

/** The API base that accepted the sign-in (see loginResolver.ts `base`). */
export const BASE_KEY = 'accountApiBase';

/**
 * Everything a signed-in session leaves in localStorage. `logout` removes all of
 * it; a key added to a feature that holds a user's data belongs in this list.
 */
export const SESSION_KEYS = [
  'accessToken',
  'refreshToken',
  'user',
  SOURCE_KEY,
  BASE_KEY,
  'aiquestion_metadata',
  // CreatePaperFlow's saved draft: a paper in progress is the author's data.
  'createPaperFlow_state',
  // The organization hint as an older build kept it: for the whole browser, and
  // still naming the last account's institute after it signed out. The hint
  // now lives in sessionStorage (tenant/orgHint.ts), cleared below.
  'orgHint',
] as const;

function local(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The stored access token, or null for none (including the "null" string older code wrote). */
export function readToken(): string | null {
  const raw = local()?.getItem('accessToken') ?? null;
  if (!raw || raw === 'null' || raw === 'undefined' || !raw.trim()) return null;
  return raw;
}

/**
 * The signed-in account's source, or null when nobody is signed in.
 *
 * A token with no recorded source predates sources: this application only ever
 * talked to one API — the organization system — so that is what it is.
 */
export function getAccountSource(): AccountSource | null {
  if (!readToken()) return null;
  return local()?.getItem(SOURCE_KEY) === 'legacy' ? 'legacy' : 'console';
}

export function storeSession(input: {
  source: AccountSource;
  token: string;
  refreshToken?: string | null;
  user: unknown;
  base?: string | null;
}): void {
  const store = local();
  if (!store) return;
  store.setItem('accessToken', input.token);
  if (input.refreshToken) store.setItem('refreshToken', input.refreshToken);
  else store.removeItem('refreshToken');
  store.setItem('user', JSON.stringify(input.user ?? null));
  store.setItem(SOURCE_KEY, input.source);
  if (input.base) store.setItem(BASE_KEY, input.base);
  else store.removeItem(BASE_KEY);
}

/**
 * The API base recorded at sign-in, or null. Callers accept it only when it is
 * one of this build's configured bases (api.ts), so a value planted in storage
 * can never send requests anywhere else.
 */
export function storedApiBase(): string | null {
  if (!readToken()) return null;
  return local()?.getItem(BASE_KEY) || null;
}

/**
 * Remove every trace of the session from this browser's storage.
 *
 * sessionStorage is cleared whole: it holds only per-session caches (the
 * organization context among them), and a partial clear is how one person's
 * cached data ends up on the next person's screen.
 *
 * NOT cleared: a student's unsent exam answers (IndexedDB, lib/answerSync.ts).
 * They are the only copy until the server confirms them, they are keyed by
 * attempt, and they can only ever be sent with that student's own session —
 * clearing them on sign-out would lose answers written offline.
 */
export function clearSessionStorage(): void {
  const store = local();
  for (const key of SESSION_KEYS) store?.removeItem(key);
  try {
    window.sessionStorage.clear();
  } catch {
    // SSR or storage refused — nothing to clear
  }
}
