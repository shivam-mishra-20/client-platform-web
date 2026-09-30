/**
 * One sign-in form, two systems: decide which one an account belongs to.
 *
 * ── The rule ────────────────────────────────────────────────────────────────
 * The ORGANIZATION system is asked first. It is the one this application is
 * built for, and it can say precisely "no such account" (404) as opposed to
 * "wrong password" (400).
 *
 *   accepted, and its organization resolves                → organization
 *   accepted, but attached to NO organization              → ask the legacy
 *                                                            system
 *   accepted, but its context does not open (refused,      → stop, and say why
 *     organization closing, service down, a learner)          — no session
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
 * ── An accepted password is not yet a session ───────────────────────────────
 * Whichever system accepts the credentials is then asked for its `/me/context`
 * with the new token, and only its answer makes a session. The realm is what
 * that BACKEND declares (`dataSource`), never inferred here from which address
 * answered or from anything about the account:
 *
 *   dataSource 'legacy'     the existing system: a legacy session, no
 *                           organization required. Its requests go to the
 *                           address that accepted it, recorded as `base` — so
 *                           a legacy database behind the organization address
 *                           (a developer's single backend) stays there.
 *   dataSource 'platform'   the organization system: a session ONLY when the
 *                           answer carries the account's organization, and
 *                           only from the organization address.
 *
 * Any other answer — 401/403, the organization closing, the service down, no
 * realm declared — ends the sign-in here with the reason on the form. The
 * token is dropped, never stored: a session the server will not honour used
 * to be kept, and the first dashboard request signed the person straight back
 * out ("You have signed out", moments after a successful sign-in).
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
  | 'context'
  | 'closing'
  | 'learner'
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
  | {
      ok: false;
      reason: LoginFailure;
      message: string;
      /** The credentials were accepted, but no session was established. */
      accepted?: boolean;
    };

export const LOGIN_MESSAGES: Record<LoginFailure, string> = {
  invalid: 'Email or password is incorrect.',
  organization: 'This account belongs to an organization. Sign in through your organization instead.',
  pending: 'Your account is waiting for approval from your institute.',
  rejected: 'Your registration was not approved. Please contact your institute.',
  unattached: "Your account isn't linked to an institute yet. Ask your institute's administrator to add you.",
  context: "Your sign-in worked, but your account couldn't be opened. Please try again, and contact your institute if it keeps happening.",
  closing: "Your institute's account is being closed, so nothing can be opened here. Contact your institute for details.",
  learner: 'Public learner accounts use the mobile learning app. This site is for accounts created by an institute.',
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
/** A resolution that is not a session. */
type Refusal = Extract<LoginResolution, { ok: false }>;

function refusal(data: unknown): Refusal {
  if (codeOf(data) === 'ORGANIZATION_ACCOUNT') {
    return { ok: false, reason: 'organization', message: serverMessage(data) ?? LOGIN_MESSAGES.organization };
  }
  const status = record(data).status;
  const reason: LoginFailure = status === 'rejected' ? 'rejected' : 'pending';
  return { ok: false, reason, message: serverMessage(data) ?? LOGIN_MESSAGES[reason] };
}

function failure(reason: LoginFailure): Refusal {
  return { ok: false, reason, message: LOGIN_MESSAGES[reason] };
}

function outcomeOf(status: number): Outcome {
  if (status === 404) return 'missing';
  if (status === 400 || status === 401) return 'wrong';
  if (status === 0) return 'unreachable';
  return 'error';
}

/** A refusal that came AFTER the credentials were accepted: no session exists. */
function accepted(resolution: Refusal): Refusal {
  return { ...resolution, accepted: true };
}

/** The organization a `/me/context` answer resolved, or null. */
function organizationIdOf(data: unknown): string | null {
  const id = record(record(data).organization).id;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/**
 * Why a context read did not open a session: the organization is closing or
 * gone (what the dashboard tells an existing session), an organization account
 * reached a legacy deployment, the service could not answer, or the context
 * refused the credential outright.
 */
function contextFailure(context: HttpResult): LoginResolution {
  const code = codeOf(context.data);
  if (code === 'ORG_DELETING' || code === 'ORG_NOT_FOUND') return accepted(failure('closing'));
  if (code === 'ORGANIZATION_ACCOUNT') return accepted(refusal(context.data));
  if (context.status === 429) return accepted(failure('throttled'));
  if (context.status === 0 || context.status >= 500) return accepted(failure('unavailable'));
  return accepted(failure('context'));
}

/**
 * The session for credentials `address` accepted — or why there is none —
 * from that backend's own `/me/context` answer (see the header).
 */
function sessionFor(
  context: HttpResult,
  loginData: unknown,
  token: string,
  base: string,
  address: 'platform' | 'legacy',
): LoginResolution {
  if (context.status !== 200) return contextFailure(context);
  const realm = record(context.data).dataSource;
  if (realm === 'legacy') return success('legacy', loginData, token, base);
  // An organization session is only ever served from the organization address
  // (api.ts sessionApiBase never sends one anywhere else).
  if (realm === 'platform' && address === 'platform' && organizationIdOf(context.data)) {
    return success('console', loginData, token, base);
  }
  return accepted(failure('context'));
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
      // A public learner has no organization to resolve and nothing to use on
      // this site: said here, instead of opening a session only to explain it.
      if (user.accountType === 'PUBLIC_LEARNER') return accepted(failure('learner'));
      report('resolving');
      const context = await deps.get(deps.platformBase, '/me/context', token);
      if (context.status === 403 && codeOf(context.data) === 'TENANT_REQUIRED') {
        organization = 'unattached';
      } else {
        return sessionFor(context, res.data, token, deps.platformBase, 'platform');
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
    if (token) {
      if (!deps.platformBase) report('resolving');
      const context = await deps.get(deps.legacyBase, '/me/context', token);
      return sessionFor(context, res.data, token, deps.legacyBase, 'legacy');
    }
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
