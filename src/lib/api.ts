import { getOrgHint } from './tenant/orgHint';
import { clearSessionStorage, getAccountSource, readToken, storedApiBase, type AccountSource } from './session';
import type { HttpResult } from './loginResolver';
import { devLog, redactUrl } from './devLog';

/**
 * The ORGANIZATION system's API base, including its namespace suffix —
 * `/platform-api` on the shared backend, where `/api` belongs to the existing
 * Abhigyan system (that one is LEGACY_API_BASE below).
 *
 * ── Why a production build refuses to guess ─────────────────────────────────
 * This used to read `process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5000/api'`,
 * and that fallback was repeated inline at twenty other call sites.
 *
 * `NEXT_PUBLIC_*` is inlined by Next at BUILD time. So a production build made
 * without the variable set does not fail at deploy, and does not fail at boot —
 * it ships a bundle in which every request is addressed to `localhost:5000`,
 * which in a browser means the VIEWER's own machine. Every call fails as a
 * network error, and the application looks exactly as it would if the backend
 * were down. The cause is invisible from the symptom.
 *
 * In development that fallback is genuinely useful and is kept. In a production
 * build it resolves to an empty string instead: `apiFetch` then throws with the
 * reason named, rather than silently addressing a machine that was never meant
 * to serve anyone. A misconfigured deployment should be obviously misconfigured.
 */
const CONFIGURED_API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || '').trim().replace(/\/+$/, '');

export const PLATFORM_API_BASE =
	CONFIGURED_API_BASE || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5000/platform-api');

/**
 * The LEGACY system's API base (the original deployment over `abhigyangurukul`).
 *
 * No development fallback, on purpose: an unset variable means this build has
 * no legacy source, and legacy accounts are simply not offered. Guessing an
 * address here would send people's passwords somewhere nobody chose.
 */
export const LEGACY_API_BASE = (process.env.NEXT_PUBLIC_LEGACY_API_BASE_URL || '').trim().replace(/\/+$/, '');

/** The API base for an account source. */
export function apiBaseFor(source: AccountSource | null): string {
	return source === 'legacy' ? LEGACY_API_BASE : PLATFORM_API_BASE;
}

/**
 * The base for the session in THIS browser, read on every call — so a request
 * made after signing in goes to the system that signed the person in.
 */
export function sessionApiBase(): string {
	const source = getAccountSource();
	// The base that accepted the sign-in, when it is one this build knows —
	// a legacy account accepted at the organization address (one backend
	// serving the legacy database) stays with that address.
	//
	// The legacy address is never an ORGANIZATION session's. One recorded there
	// was made before /api and /platform-api were separated, when /api was the
	// organization address: sent there now it reaches the existing system,
	// which refuses organization accounts (ORGANIZATION_ACCOUNT), and the
	// dashboard answers that refusal by signing the person out.
	const recorded = storedApiBase();
	if (recorded && recorded === PLATFORM_API_BASE) return recorded;
	if (recorded && recorded === LEGACY_API_BASE && source === 'legacy') return recorded;
	return apiBaseFor(source);
}

/**
 * The session's base, resolved once per page load, for the call sites that
 * build their own URLs (downloads, event streams, images). Signing in and out
 * always reloads the page, so this cannot outlive the session it was read for.
 */
export const API_BASE = typeof window === 'undefined' ? PLATFORM_API_BASE : sessionApiBase();

/** True when this build shipped with no address configured. */
export const API_BASE_CONFIGURED = API_BASE !== '';

const UNCONFIGURED =
	'NEXT_PUBLIC_API_BASE_URL was not set when this build was created, so it has no API address. ' +
	'Set it in the build environment and rebuild — it is inlined at build time, not read at runtime.';

/**
 * The base, or a thrown explanation. For callers that build their own URL and
 * would otherwise produce a same-origin path that 404s against this app.
 */
export function requireApiBase(): string {
	const base = sessionApiBase();
	if (!base) throw new Error(UNCONFIGURED);
	return base;
}

/**
 * One request to an explicit base that never throws: `status: 0` for no answer.
 * For the sign-in flow, which asks two systems in turn and must tell "no such
 * account" from "could not reach it".
 */
export async function requestAt(
	base: string,
	path: string,
	init: { method?: string; body?: unknown; token?: string } = {},
): Promise<HttpResult> {
	try {
		const headers: Record<string, string> = { 'Content-Type': 'application/json' };
		if (init.token) headers.Authorization = `Bearer ${init.token}`;
		const res = await fetch(`${base}${path}`, {
			method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
			headers,
			body: init.body === undefined ? undefined : JSON.stringify(init.body),
		});
		let data: unknown = null;
		try {
			data = await res.json();
		} catch {
			// not json
		}
		return { status: res.status, data };
	} catch {
		return { status: 0, data: null };
	}
}

/**
 * The session is over (revoked, expired past refresh, organization gone):
 * forget it entirely and go back to sign-in. A hard navigation, so no screen
 * keeps rendering the previous person's data from memory.
 */
function endSession(): void {
	if (typeof window === 'undefined') return;
	clearSessionStorage();
	window.location.replace('/login?session=expired');
}

/**
 * The API ORIGIN, without the namespace suffix (`/platform-api` or `/api`).
 * For static assets served at the origin (e.g. `/uploads/…`) — NOT for API
 * calls: an API path built on the origin would leave this session's
 * namespace, so those use the session's base (`API_BASE`) instead.
 *
 * For the handful of callers that cannot go through `apiFetch` — an
 * EventSource stream, which takes a URL and not a fetch — and which therefore
 * have to build their own. They used to read a second environment variable,
 * `NEXT_PUBLIC_API_URL`, that nothing else in this application sets, with a
 * hardcoded `http://localhost:5000` fallback; every deployment whose API lived
 * anywhere else silently talked to nothing.
 *
 * One base, derived from the one variable that is actually configured.
 */
export const API_ORIGIN = API_BASE.replace(/\/(?:platform-)?api\/?$/, '');

/** The session's API origin, read now — for code that builds a URL long after load. */
export function sessionApiOrigin(): string {
	return sessionApiBase().replace(/\/(?:platform-)?api\/?$/, '');
}

/**
 * Refreshable sessions.
 *
 * The web panel signs in with `session: 'refresh'`: a 15-minute access token
 * and a rotating 30-day refresh token, instead of the legacy 10-year token. When
 * the server answers TOKEN_EXPIRED, the next request refreshes ONCE — shared by
 * every request that expired at the same moment — and retries. A session the
 * server has revoked (password change, "sign out everywhere", an admin signing
 * this account out) is cleared, so the route guard sends the person to sign in.
 */
let refreshing: Promise<boolean> | null = null;

export function refreshSession(): Promise<boolean> {
	if (refreshing) return refreshing;
	refreshing = (async () => {
		try {
			const refreshToken = typeof window !== 'undefined' ? localStorage.getItem('refreshToken') : null;
			if (!refreshToken) return false;
			const res = await fetch(`${requireApiBase()}/auth/refresh`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ refreshToken }),
			});
			if (!res.ok) {
				localStorage.removeItem('refreshToken');
				return false;
			}
			const body = (await res.json()) as { token?: string; refreshToken?: string };
			if (!body.token || !body.refreshToken) return false;
			localStorage.setItem('accessToken', body.token);
			localStorage.setItem('refreshToken', body.refreshToken);
			return true;
		} catch {
			return false;
		}
	})();
	const done = refreshing;
	void done.finally(() => {
		refreshing = null;
	});
	return done;
}

function sessionCode(data: unknown): string | null {
	return data && typeof data === 'object' && typeof (data as { code?: unknown }).code === 'string'
		? String((data as { code: string }).code)
		: null;
}

export async function apiFetch(path: string, options: RequestInit = {}, _retried = false): Promise<unknown> {
	const url = path.startsWith('http') ? path : `${requireApiBase()}${path.startsWith('/') ? path : `/${path}`}`;

	const headers = new Headers(options.headers || {});
	// `readToken` treats the "null"/"undefined" strings older code wrote as no
	// token, so no Authorization header is sent for them. Nothing about the
	// token is ever logged.
	const token: string | null = readToken();
	if (token) headers.set('Authorization', `Bearer ${token}`);

	// ── Pre-authentication tenant routing ────────────────────────────────────
	// Only sent when the browser has actually learned an organization, and only
	// as a routing hint — the server rejects it outright if it disagrees with a
	// signed token, and re-derives the organization from the claim whenever one
	// exists. Its single job is letting a login screen be branded before there
	// is a credential to brand it with. See lib/tenant/orgHint.ts.
	// Sent ONLY when there is no token. With a token the signed `orgId` claim is
	// authoritative and a hint alongside it is at best redundant — and at worst
	// a 400, because the server rejects a hint that disagrees with a claim
	// rather than reconciling the two, and the remembered hint is a slug while
	// the claim is an id.
	if (!token && !headers.has('X-Org-Id')) {
		try {
			const hint = getOrgHint();
			if (hint) headers.set('X-Org-Id', hint);
		} catch {
			// never block a request over a cosmetic hint
		}
	}

	if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
		headers.set('Content-Type', 'application/json');
	}

	devLog('[apiFetch]', options.method || 'GET', redactUrl(url));

	const res = await fetch(url, { 
		...options,
		headers,
		credentials: 'include' // Ensure cookies and credentials are sent with cross-origin requests
	});

	// handle common status codes
	if (res.status === 204) return null;
	let data: unknown = null;
	try {
		data = await res.json();
	} catch {
		// not json
	}

		if (res.status === 401 && token && typeof window !== 'undefined') {
			const code = sessionCode(data);
			if (code === 'TOKEN_EXPIRED' && !_retried && (await refreshSession())) {
				return apiFetch(path, options, true);
			}
			if (code === 'SESSION_REVOKED' || code === 'TOKEN_EXPIRED' || code === 'ORG_NOT_FOUND') {
				// This credential is finished; keep nothing that would resurrect it,
				// and nothing of the person it belonged to.
				endSession();
			}
		}

		if (!res.ok) {
					function getErrorMessage(obj: unknown): string | null {
						if (typeof obj !== 'object' || obj === null) return null;
						const rec = obj as Record<string, unknown>;
						if (typeof rec['message'] === 'string' && rec['message'].trim()) return rec['message'];
						if (typeof rec['error'] === 'string' && rec['error'].trim()) return rec['error'];
						if (Array.isArray(rec['errors']) && rec['errors'].length > 0) {
							const first = rec['errors'][0];
							if (typeof first === 'string') return first;
							if (typeof first === 'object' && first !== null && typeof (first as Record<string, unknown>)['message'] === 'string') {
								return String((first as Record<string, unknown>)['message']);
							}
						}
						return null;
					}

				const message = getErrorMessage(data) || res.statusText || 'API error';
			// Status and route only — never the response body, which can carry
			// a student's or parent's details.
			devLog('[apiFetch] failed', res.status, options.method || 'GET', redactUrl(url));
			const err = new Error(message) as Error & { status?: number; data?: unknown };
			err.status = res.status;
			err.data = data;
			throw err;
		}

	return data;
}

/**
 * An authenticated request that hands back the raw `Response`.
 *
 * For the callers `apiFetch` does not fit: a file download read as a blob, a
 * multipart upload whose answer the caller parses itself. They used to call
 * `fetch` with the token copied out of storage, which skipped the session
 * handling below — so once the 15-minute access token lapsed, every one of
 * them failed until some other request happened to renew it.
 *
 * Same session rules as `apiFetch`: this session's token is attached, an
 * expired one is renewed ONCE and the request retried, and a session the
 * server refuses is ended. What it does not do is parse the body or throw on
 * an error status — callers read `res.ok` exactly as they did with `fetch`.
 * A relative `path` is resolved against this session's API base.
 */
export async function authFetch(path: string, init: RequestInit = {}, _retried = false): Promise<Response> {
	const url = path.startsWith('http') ? path : `${requireApiBase()}${path.startsWith('/') ? path : `/${path}`}`;
	const headers = new Headers(init.headers || {});
	const token = readToken();
	if (token) headers.set('Authorization', `Bearer ${token}`);

	const res = await fetch(url, { ...init, headers });

	if (res.status === 401 && token && typeof window !== 'undefined') {
		let code: string | null = null;
		try {
			code = sessionCode(await res.clone().json());
		} catch {
			// not json
		}
		if (code === 'TOKEN_EXPIRED' && !_retried && (await refreshSession())) {
			return authFetch(path, init, true);
		}
		if (code === 'SESSION_REVOKED' || code === 'TOKEN_EXPIRED' || code === 'ORG_NOT_FOUND') {
			endSession();
		}
	}
	return res;
}
