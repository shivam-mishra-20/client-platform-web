/**
 * One sign-in form, two systems: decide which one an account belongs to.
 *
 * ── The rule ────────────────────────────────────────────────────────────────
 * The ORGANIZATION system is asked first. It is the one this application is
 * built for, and it can say precisely "no such account" (404) as opposed to
 * "wrong password" (400).
 *
 *   accepted, and the account belongs to an organization   → organization
 *   accepted, and it is a public learner                   → organization (the
 *                                                            app routes it on)
 *   accepted, but attached to NO organization              → ask the legacy
 *                                                            system
 *   no such account / wrong password                       → ask the legacy
 *                                                            system
 *   pending / rejected / throttled                         → stop, and say so
 *
 * "Attached to no organization" matters: an organization database seeded from
 * a copy of the legacy one holds legacy accounts with no organization. Such an
 * account signing in there would reach nothing — every request answers
 * TENANT_REQUIRED — so it is treated as not being an organization account at
 * all, and the legacy system is asked.
 *
 * A deployment can also SAY what it is: `/me/context` answers `dataSource:
 * 'legacy'` from a legacy deployment. An account accepted by the configured
 * organization address that turns out to be a legacy deployment (a developer
 * pointing one backend at the legacy database, say) is a LEGACY account — and
 * its requests go to the address that accepted it, which is recorded as the
 * session's `base`.
 *
 * When neither system accepts the credentials the answer is one sentence that
 * does not say which system knew the email: this form is the same for everyone
 * and should not be a way to find out where an address has an account.
 *
 * Pure — the HTTP is injected — so every branch is testable without a server.
 */

export type LoginSource = 'console' | 'legacy';

/** `status: 0` means the request never got an answer (network, CORS, DNS). */
export interface HttpResult {
  status: number;
  data: unknown;
}

/**
 * How far a sign-in has got, for the form to show:
 *
 *   verifying   the credentials are with the first system
 *   resolving   they were accepted, or the second system is being asked —
 *               either way, which account (and system) this is is being worked out
 */
export type LoginStep = 'verifying' | 'resolving';

export interface LoginDeps {
  /** The organization system's API base, or '' when this build has none. */
  platformBase: string;
  /** The legacy system's API base, or '' when this build has none. */
  legacyBase: string;
  post(base: string, path: string, body: unknown): Promise<HttpResult>;
  get(base: string, path: string, token: string): Promise<HttpResult>;
  /** Told each step as it starts. Reporting only — it decides nothing. */
  progress?(step: LoginStep): void;
}

export type LoginFailure =
  | 'invalid'
  | 'organization'
  | 'pending'
  | 'rejected'
  | 'unattached'
  | 'throttled'
  | 'unavailable'
  | 'unconfigured';

export type LoginResolution =
  | {
      ok: true;
      source: LoginSource;
      token: string;
      refreshToken: string | null;
      user: Record<string, unknown>;
      /** The API base that accepted the credentials; the session talks to it. */
      base: string;
    }
  | { ok: false; reason: LoginFailure; message: string };

export const LOGIN_MESSAGES: Record<LoginFailure, string> = {
  invalid: 'Email or password is incorrect.',
  organization: 'This account belongs to an organization. Sign in through your organization instead.',
  pending: 'Your account is waiting for approval from your institute.',
  rejected: 'Your registration was not approved. Please contact your institute.',
  unattached: "Your account isn't linked to an institute yet. Ask your institute's administrator to add you.",
  throttled: 'Too many sign-in attempts. Please wait a few minutes and try again.',
  unavailable: "We couldn't reach the sign-in service. Check your connection and try again.",
  unconfigured: "Sign-in isn't set up for this site yet.",
};

type Outcome = 'missing' | 'wrong' | 'unattached' | 'unreachable' | 'error';

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

function tokenOf(data: unknown): string | null {
  const token = record(data).token;
  return typeof token === 'string' && token.length > 0 ? token : null;
}

function codeOf(data: unknown): string | null {
  const code = record(data).code;
  return typeof code === 'string' ? code : null;
}

function serverMessage(data: unknown): string | null {
  const message = record(data).message;
  return typeof message === 'string' && message.trim() ? message.trim() : null;
}

function success(source: LoginSource, data: unknown, token: string, base: string): LoginResolution {
  const body = record(data);
  return {
    ok: true,
    source,
    token,
    refreshToken: typeof body.refreshToken === 'string' ? body.refreshToken : null,
    user: record(body.user),
    base,
  };
}

/**
 * A 403 from a login endpoint: the account exists but may not sign in here —
 * not approved yet, rejected, or an organization account at a legacy
 * deployment (ORGANIZATION_ACCOUNT).
 */
function refusal(data: unknown): LoginResolution {
  if (codeOf(data) === 'ORGANIZATION_ACCOUNT') {
    return { ok: false, reason: 'organization', message: serverMessage(data) ?? LOGIN_MESSAGES.organization };
  }
  const status = record(data).status;
  const reason: LoginFailure = status === 'rejected' ? 'rejected' : 'pending';
  return { ok: false, reason, message: serverMessage(data) ?? LOGIN_MESSAGES[reason] };
}

function failure(reason: LoginFailure): LoginResolution {
  return { ok: false, reason, message: LOGIN_MESSAGES[reason] };
}

function outcomeOf(status: number): Outcome {
  if (status === 404) return 'missing';
  if (status === 400 || status === 401) return 'wrong';
  if (status === 0) return 'unreachable';
  return 'error';
}

export async function resolveLogin(
  credentials: { email: string; password: string },
  deps: LoginDeps,
): Promise<LoginResolution> {
  if (!deps.platformBase && !deps.legacyBase) return failure('unconfigured');

  // Refreshable sessions where the server supports them; a server that does
  // not simply ignores the field and returns its usual token.
  const body = { email: credentials.email.trim(), password: credentials.password, session: 'refresh' };

  const report = (step: LoginStep) => {
    try {
      deps.progress?.(step);
    } catch {
      // A display callback never gets to break a sign-in.
    }
  };

  // ── 1. The organization system ─────────────────────────────────────────────
  let organization: Outcome | null = null;
  report('verifying');
  if (deps.platformBase) {
    const res = await deps.post(deps.platformBase, '/auth/login', body);
    const token = res.status === 200 ? tokenOf(res.data) : null;
    if (token) {
      const user = record(record(res.data).user);
      if (user.accountType === 'PUBLIC_LEARNER') return success('console', res.data, token, deps.platformBase);
      report('resolving');
      const context = await deps.get(deps.platformBase, '/me/context', token);
      if (context.status === 403 && codeOf(context.data) === 'TENANT_REQUIRED') {
        organization = 'unattached';
      } else if (context.status === 200 && record(context.data).dataSource === 'legacy') {
        // The configured organization address is serving the LEGACY database:
        // a legacy account, whose requests stay with the address that took it.
        return success('legacy', res.data, token, deps.platformBase);
      } else {
        // An organization account — or one whose organization state the
        // dashboard will explain (being deleted, suspended). Either way, theirs.
        return success('console', res.data, token, deps.platformBase);
      }
    } else if (res.status === 403) {
      return refusal(res.data);
    } else if (res.status === 429) {
      return failure('throttled');
    } else {
      organization = res.status === 200 ? 'error' : outcomeOf(res.status);
    }
  }

  // ── 2. The legacy system ───────────────────────────────────────────────────
  if (deps.legacyBase) {
    // Asking a second system is part of working out whose account this is.
    if (deps.platformBase) report('resolving');
    const res = await deps.post(deps.legacyBase, '/auth/login', body);
    const token = res.status === 200 ? tokenOf(res.data) : null;
    if (token) return success('legacy', res.data, token, deps.legacyBase);
    if (res.status === 403) return refusal(res.data);
    if (res.status === 429) return failure('throttled');

    const legacy = res.status === 200 ? 'error' : outcomeOf(res.status);
    if (legacy === 'unreachable' || legacy === 'error') {
      // The legacy system could not answer. Only an organization system that
      // positively knew the account can turn that into "incorrect".
      if (organization === 'wrong') return failure('invalid');
      if (organization === 'unattached') return failure('unattached');
      return failure('unavailable');
    }
    // The legacy system answered: it does not know these credentials.
    if (organization === 'unattached') return failure('unattached');
    if (organization === 'unreachable' || organization === 'error') {
      return legacy === 'wrong' ? failure('invalid') : failure('unavailable');
    }
    return failure('invalid');
  }

  // ── No legacy system configured ────────────────────────────────────────────
  if (organization === 'unattached') return failure('unattached');
  if (organization === 'unreachable' || organization === 'error') return failure('unavailable');
  return failure('invalid');
}
