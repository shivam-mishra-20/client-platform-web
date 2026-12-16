import { apiFetch, LEGACY_API_BASE, PLATFORM_API_BASE, requestAt } from './api';
import { notifyAuthChanged, resetTenantState } from './tenant/context';
import { resolveLogin, type LoginFailure, type LoginStep } from './loginResolver';
import { clearSessionStorage, getAccountSource, readToken, storeSession, type AccountSource } from './session';
import { homeForSource } from './experience';

export type Credentials = { email: string; password: string };
export type User = { id?: string; email?: string; role?: 'admin' | 'teacher' | 'student' | 'parent' | string; name?: string; classLevel?: string; batch?: string; firebaseUid?: string; accountType?: string };

export { getAccountSource };
export type { AccountSource };

/** A sign-in the systems refused, with the one sentence to show for it. */
export class LoginError extends Error {
	reason: LoginFailure;
	constructor(reason: LoginFailure, message: string) {
		super(message);
		this.reason = reason;
	}
}

/**
 * Sign in with one form, whichever system the account belongs to.
 *
 * `resolveLogin` asks the organization system first and the legacy system
 * second (see loginResolver.ts for the rule). The system that accepts the
 * credentials becomes the session's SOURCE: every later request goes there, and
 * it decides which screens the account gets.
 */
export async function login(
	credentials: Credentials,
	options: { onStep?: (step: LoginStep) => void } = {},
): Promise<{ source: AccountSource; user: User }> {
	const result = await resolveLogin(credentials, {
		platformBase: PLATFORM_API_BASE,
		legacyBase: LEGACY_API_BASE,
		post: (base, path, body) => requestAt(base, path, { method: 'POST', body }),
		get: (base, path, token) => requestAt(base, path, { token }),
		progress: options.onStep,
	});
	if (!result.ok) {
		// Credentials a backend accepted but could not open (loginResolver.ts)
		// are not a session: none was stored, and nothing an earlier session
		// left in this browser may stand in for it.
		if (result.accepted) clearSessionStorage();
		throw new LoginError(result.reason, result.message);
	}

	// A new session starts from nothing: whatever the previous person left in
	// this browser — their organization, colours, cached context — goes first.
	logout();
	storeSession({
		source: result.source,
		token: result.token,
		refreshToken: result.refreshToken,
		user: result.user,
		base: result.base,
	});
	notifyAuthChanged();
	return { source: result.source, user: result.user as User };
}

/**
 * Forget the session in this browser: tokens, the account, its source, the
 * organization context, the organization hint, cached data and branding. Does
 * not navigate — `signOut` does.
 */
export function logout() {
	try {
		if (typeof window !== 'undefined') {
			clearSessionStorage();
			// Clears the cached context, forgets the organization hint and puts
			// the default palette back. The next person at this browser may
			// belong to a different institute, and leaving the previous one's
			// colours and cached modules on screen would be both wrong and a
			// small disclosure.
			resetTenantState();
		}
	} catch {
		// ignore
	}
}

/**
 * Sign out and land on the public sign-in screen — with a full page load, so
 * nothing the previous session rendered survives in memory.
 */
export function signOut(): void {
	logout();
	if (typeof window !== 'undefined') window.location.replace('/login?signedOut=1');
}

export function getToken() {
	return readToken();
}

export function getAuthHeader(): Record<string, string> {
	const token = getToken();
	return token ? { Authorization: `Bearer ${token}` } : {};
}

export function getUser(): User | null {
	if (typeof window === 'undefined') return null;
	try {
		const raw = localStorage.getItem('user');
		return raw ? (JSON.parse(raw) as User) : null;
	} catch {
		return null;
	}
}

export function setUser(user: User) {
	if (typeof window === 'undefined') return;
	localStorage.setItem('user', JSON.stringify(user));
}

// Admin-only: create user via backend
export async function adminCreateUser(payload: { name: string; email: string; password: string; role: 'admin' | 'teacher' | 'student'; classLevel?: string; batch?: string; empCode?: string }) {
	const { apiFetch } = await import('./api');
	return apiFetch('/users', { method: 'POST', body: JSON.stringify(payload) });
}

// Get admin dashboard stats
export async function getAdminStats() {
	const { apiFetch } = await import('./api');
	return apiFetch('/users/dashboard');
}

// Validate token and retrieve current user from backend
export async function fetchMe() {
	const { apiFetch } = await import('./api');
	return apiFetch('/auth/me');
}

/**
 * Where an account belongs after signing in — one definition for every router.
 * An organization administrator lands in App Management; a legacy account on
 * the screens it always had. See lib/experience.ts.
 */
export function homeFor(role: string | undefined, source: AccountSource | null = getAccountSource()): string {
	return homeForSource(role, source);
}

/** Sign this account out on every device, then locally. */
export async function logoutEverywhere() {
	try {
		await apiFetch('/auth/logout-all', { method: 'POST' });
	} finally {
		signOut();
	}
}
