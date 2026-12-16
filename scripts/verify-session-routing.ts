/**
 * One sign-in, two systems, two experiences — the rules, checked.
 *
 *   npm run verify:session
 *
 * Covers what decides where an account goes and what survives it:
 *
 *   · which system an account belongs to (lib/loginResolver.ts), across every
 *     combination of answers the two systems can give — including an account
 *     the organization system knows but has attached to no organization;
 *   · that a refusal never says which system knew the email;
 *   · where each source and role lands (lib/experience.ts);
 *   · that every old admin-panel address has an App Management equivalent for
 *     an organization's administrator, and platform tools have none;
 *   · which screens are public;
 *   · that signing out removes every key a session writes (lib/session.ts);
 *   · that the sign-in reports its progress without it changing any decision;
 *   · that an organization hint lives only as long as the tab that learned it
 *     (lib/tenant/orgHint.ts) — a signed-out screen never wears a previous
 *     session's institute.
 *
 * Pure: no server, no browser. The end-to-end proof against real backends is
 * central-be `npm run safety:web-login`.
 */

import { LOGIN_MESSAGES, resolveLogin, type HttpResult, type LoginDeps, type LoginResolution } from '../src/lib/loginResolver';
import {
  APP_MANAGEMENT,
  consoleAdminPath,
  homeForSource,
  isPublicPath,
  roleMenu,
  unavailableReasonFor,
} from '../src/lib/experience';

let checks = 0;
let failures = 0;

function check(label: string, ok: boolean, detail = '') {
  checks++;
  if (ok) console.log(`  ✓ ${label}`);
  else {
    failures++;
    console.log(`  ✗ ${label}${detail ? `\n      ${detail}` : ''}`);
  }
}

function eq<T>(label: string, actual: T, expected: T) {
  check(label, JSON.stringify(actual) === JSON.stringify(expected), `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

function section(title: string) {
  console.log(`\n${title}`);
}

/* ══ A scripted pair of systems ═════════════════════════════════════════════ */

const PLATFORM = 'https://platform.example/api';
const LEGACY = 'https://legacy.example/api';

type Script = {
  platformLogin?: HttpResult;
  platformContext?: HttpResult;
  legacyLogin?: HttpResult;
  legacyContext?: HttpResult;
};

const ok = (extra: Record<string, unknown> = {}): HttpResult => ({
  status: 200,
  data: { token: 'tkn', user: { id: 'u1', role: 'admin', ...extra } },
});
const missing: HttpResult = { status: 404, data: { message: "You don't seem to have an account.", status: 'account-not-found' } };
const wrong: HttpResult = { status: 400, data: { message: 'Invalid credentials' } };
const pending: HttpResult = { status: 403, data: { message: 'Your account is pending admin approval.', status: 'pending' } };
const rejected: HttpResult = { status: 403, data: { message: 'Your account registration was rejected.', status: 'rejected' } };
const throttled: HttpResult = { status: 429, data: { message: 'Too many attempts' } };
const down: HttpResult = { status: 0, data: null };
const broken: HttpResult = { status: 502, data: null };
const orgContext: HttpResult = { status: 200, data: { organization: { id: 'org1', name: 'Lakeside Academy' }, dataSource: 'platform' } };
const legacyRealmContext: HttpResult = { status: 200, data: { organization: null, dataSource: 'legacy' } };
const unattachedContext: HttpResult = { status: 403, data: { code: 'TENANT_REQUIRED' } };

function deps(script: Script, bases: { platform?: string; legacy?: string } = {}) {
  const calls: string[] = [];
  const d: LoginDeps = {
    platformBase: bases.platform ?? PLATFORM,
    legacyBase: bases.legacy ?? LEGACY,
    async post(base, path, body) {
      calls.push(`POST ${base === PLATFORM ? 'platform' : 'legacy'}${path}`);
      const b = body as Record<string, unknown>;
      if (b.session !== 'refresh') throw new Error('expected a refreshable-session request');
      if (base === PLATFORM) return script.platformLogin ?? missing;
      return script.legacyLogin ?? missing;
    },
    async get(base, path, token) {
      calls.push(`GET ${base === PLATFORM ? 'platform' : 'legacy'}${path}`);
      if (token !== 'tkn') throw new Error('context read with the wrong token');
      if (base === PLATFORM) return script.platformContext ?? orgContext;
      return script.legacyContext ?? legacyRealmContext;
    },
  };
  return { d, calls };
}

// Read a resolution without relying on union narrowing (this file is compiled
// standalone, without strict mode).
const field = (r: LoginResolution, key: string): unknown => (r as unknown as Record<string, unknown>)[key];
const reasonOf = (r: LoginResolution) => (r.ok ? null : field(r, 'reason'));
const messageOf = (r: LoginResolution) => (r.ok ? null : field(r, 'message'));
const sourceOf = (r: LoginResolution) => (r.ok ? field(r, 'source') : null);

async function resolve(script: Script, bases?: { platform?: string; legacy?: string }) {
  const { d, calls } = deps(script, bases);
  const result = await resolveLogin({ email: '  admin@lakeside.test ', password: 'pw' }, d);
  return { result, calls };
}

async function main() {
  /* ══ 1. Which system ═══════════════════════════════════════════════════ */
  section('which system an account belongs to');
  {
    const { result, calls } = await resolve({ platformLogin: ok(), platformContext: orgContext });
    eq('an organization account signs in to the organization system', sourceOf(result), 'console');
    eq('...after confirming it belongs to an organization, and never asking the legacy system', calls, [
      'POST platform/auth/login',
      'GET platform/me/context',
    ]);
  }
  {
    const { result, calls } = await resolve({ platformLogin: missing, legacyLogin: ok({ role: 'teacher' }) });
    eq('an account the organization system does not know is a legacy account', sourceOf(result), 'legacy');
    eq('...found by asking the legacy system second, which declares its realm', calls, [
      'POST platform/auth/login',
      'POST legacy/auth/login',
      'GET legacy/me/context',
    ]);
  }
  {
    const { result } = await resolve({ platformLogin: wrong, legacyLogin: ok() });
    eq('a password the organization system rejects can still be a legacy account', sourceOf(result), 'legacy');
  }
  {
    const { result, calls } = await resolve({ platformLogin: ok(), platformContext: unattachedContext, legacyLogin: ok() });
    eq(
      'an organization-system account attached to NO organization is not an organization account',
      sourceOf(result),
      'legacy',
    );
    check('...the legacy system is asked with the same credentials', calls.includes('POST legacy/auth/login'));
  }
  {
    const { result, calls } = await resolve({ platformLogin: ok({ accountType: 'PUBLIC_LEARNER' }) });
    eq('a public learner gets no session here — the form explains the learning app', reasonOf(result), 'learner');
    check('...without a context read (learners have no organization)', !calls.includes('GET platform/me/context'));
    check('...and without asking the legacy system', !calls.some((c) => c.includes('legacy/')));
  }
  {
    const { result } = await resolve({ platformLogin: ok(), platformContext: { status: 423, data: { code: 'ORG_DELETING' } } });
    eq('an organization being closed gets no session — the form says so', reasonOf(result), 'closing');
  }
  {
    const { result } = await resolve({ platformLogin: ok(), platformContext: down });
    eq('a context read that cannot be answered → no session, "unavailable"', reasonOf(result), 'unavailable');
  }
  {
    const body = { token: 'tkn', refreshToken: 'rfr', user: { id: 'u1' } };
    const { result } = await resolve({ platformLogin: { status: 200, data: body } });
    eq('a refresh token is carried through', (result.ok ? field(result, 'refreshToken') : null), 'rfr');
  }

  /* ══ 2. Refusals ═══════════════════════════════════════════════════════ */
  section('refusals say one sentence, and never which system knew the email');
  {
    const a = await resolve({ platformLogin: missing, legacyLogin: missing });
    const b = await resolve({ platformLogin: wrong, legacyLogin: missing });
    const c = await resolve({ platformLogin: missing, legacyLogin: wrong });
    const d = await resolve({ platformLogin: wrong, legacyLogin: wrong });
    for (const [label, r] of [['unknown everywhere', a], ['wrong on the organization system', b], ['wrong on the legacy system', c], ['wrong on both', d]] as const) {
      eq(`${label} → "incorrect"`, reasonOf(r.result), 'invalid');
    }
    check(
      'all four read identically',
      new Set([a, b, c, d].map((r) => messageOf(r.result))).size === 1,
    );
  }
  {
    const { result, calls } = await resolve({ platformLogin: pending });
    eq('pending on the organization system → stop, and say so', reasonOf(result), 'pending');
    eq('...without asking the legacy system', calls, ['POST platform/auth/login']);
    eq('...in the server\'s own words', messageOf(result), 'Your account is pending admin approval.');
  }
  {
    const { result } = await resolve({ platformLogin: missing, legacyLogin: rejected });
    eq('rejected on the legacy system → say so', reasonOf(result), 'rejected');
  }
  {
    const { result, calls } = await resolve({ platformLogin: throttled });
    eq('throttled → stop at once', reasonOf(result), 'throttled');
    eq('...without trying the other system', calls.length, 1);
  }
  {
    const { result } = await resolve({ platformLogin: ok(), platformContext: unattachedContext, legacyLogin: missing });
    eq('right password, no organization, not a legacy account → "not linked to an institute"', reasonOf(result), 'unattached');
  }

  /* ══ 3. Outages are not "incorrect" ═════════════════════════════════════ */
  section('a system that cannot answer never turns into "incorrect password"');
  {
    const { result } = await resolve({ platformLogin: missing, legacyLogin: down });
    eq('organization: no such account, legacy: unreachable → unavailable', reasonOf(result), 'unavailable');
  }
  {
    const { result } = await resolve({ platformLogin: down, legacyLogin: missing });
    eq('organization unreachable, legacy: no such account → unavailable', reasonOf(result), 'unavailable');
  }
  {
    const { result } = await resolve({ platformLogin: broken, legacyLogin: missing });
    eq('organization 5xx, legacy: no such account → unavailable', reasonOf(result), 'unavailable');
  }
  {
    const { result } = await resolve({ platformLogin: wrong, legacyLogin: down });
    eq('organization knew the account and rejected the password → incorrect', reasonOf(result), 'invalid');
  }
  {
    const { result } = await resolve({ platformLogin: down, legacyLogin: wrong });
    eq('legacy knew the account and rejected the password → incorrect', reasonOf(result), 'invalid');
  }
  {
    const { result } = await resolve({ platformLogin: down }, { legacy: '' });
    eq('organization unreachable and no legacy system → unavailable', reasonOf(result), 'unavailable');
  }

  /* ══ 4. Configuration ══════════════════════════════════════════════════ */
  section('a build without a legacy system simply does not offer it');
  {
    const { result, calls } = await resolve({ platformLogin: missing }, { legacy: '' });
    eq('no legacy base → "incorrect", never a guessed address', reasonOf(result), 'invalid');
    check('...and nothing is sent anywhere else', calls.every((c) => c.includes('platform')));
  }
  {
    const { result, calls } = await resolve({ legacyLogin: ok() }, { platform: '' });
    eq('no organization base → the legacy system alone', sourceOf(result), 'legacy');
    eq('...asked directly, then its realm confirmed', calls, ['POST legacy/auth/login', 'GET legacy/me/context']);
  }
  {
    const { result } = await resolve({}, { platform: '', legacy: '' });
    eq('no base at all → "not set up"', reasonOf(result), 'unconfigured');
  }
  check('every failure has a message', Object.values(LOGIN_MESSAGES).every((m) => typeof m === 'string' && m.length > 10));

  /* ══ 4b. An accepted password is not yet a session ══════════════════════ */
  section('a session exists only once the backend has opened its context');
  {
    const cases: [string, HttpResult, string][] = [
      ['an unexplained 401', { status: 401, data: { message: 'Invalid token' } }, 'context'],
      ['a revoked session', { status: 401, data: { code: 'SESSION_REVOKED' } }, 'context'],
      ['another organization\'s context', { status: 403, data: { code: 'TENANT_MISMATCH' } }, 'context'],
      ['an organization that is gone', { status: 401, data: { code: 'ORG_NOT_FOUND' } }, 'closing'],
      ['an organization context with no organization', { status: 200, data: { organization: null, dataSource: 'platform' } }, 'context'],
      ['a context that declares no realm', { status: 200, data: { organization: { id: 'org1' } } }, 'context'],
      ['a context the service cannot answer', { status: 503, data: null }, 'unavailable'],
      ['a throttled context read', { status: 429, data: null }, 'throttled'],
    ];
    for (const [label, context, reason] of cases) {
      const { result, calls } = await resolve({ platformLogin: ok(), platformContext: context, legacyLogin: ok() });
      eq(`organization address, ${label} → "${reason}", no session`, reasonOf(result), reason);
      check('...marked as accepted-but-not-opened, with no token', field(result, 'accepted') === true && !field(result, 'token'));
      check('...and never retried against the legacy system', !calls.some((c) => c.includes('legacy/')));
    }
  }
  {
    const { result } = await resolve({ platformLogin: missing, legacyLogin: ok(), legacyContext: { status: 401, data: { message: 'Invalid token' } } });
    eq('legacy address, context refused → "context", no session', reasonOf(result), 'context');
    check('...marked as accepted-but-not-opened', field(result, 'accepted') === true);
  }
  {
    const { result } = await resolve({ platformLogin: missing, legacyLogin: ok(), legacyContext: orgContext });
    eq('legacy address declaring the organization realm → no session (never an organization session there)', reasonOf(result), 'context');
  }
  {
    const { result } = await resolve({ platformLogin: missing, legacyLogin: ok(), legacyContext: { status: 404, data: null } });
    eq('legacy address that declares no realm (no /me/context) → no session', reasonOf(result), 'context');
  }
  {
    const { result } = await resolve({ platformLogin: missing, legacyLogin: ok() });
    eq('legacy address declaring the legacy realm → a legacy session, no organization needed', sourceOf(result), 'legacy');
  }
  {
    const { result } = await resolve({ platformLogin: wrong, legacyLogin: wrong });
    check('a wrong password is not "accepted"', !field(result, 'accepted'));
  }

  /* ══ 5. Where each account lands ═══════════════════════════════════════ */
  section('where each account lands');
  eq('organization admin → App Management, the only admin area', homeForSource('admin', 'console'), APP_MANAGEMENT);
  eq('organization teacher → teacher dashboard', homeForSource('teacher', 'console'), '/dashboard/teacher');
  eq('organization student → student dashboard', homeForSource('student', 'console'), '/dashboard/student');
  eq('organization parent → parent dashboard', homeForSource('parent', 'console'), '/dashboard/parent');
  eq('legacy admin → the old admin panel, as before', homeForSource('admin', 'legacy'), '/dashboard/admin');
  eq('legacy teacher → as before', homeForSource('teacher', 'legacy'), '/dashboard/teacher');
  eq('legacy student → as before', homeForSource('student', 'legacy'), '/dashboard/student');

  /* ══ 6. The old admin panel, for an organization administrator ════════ */
  section('every old admin address has an App Management home');
  const q = (s: string) => new URLSearchParams(s);
  eq('the old dashboard → App Management', consoleAdminPath('/dashboard/admin', q('tab=dashboard')), APP_MANAGEMENT);
  eq('no tab → App Management', consoleAdminPath('/dashboard/admin', q('')), APP_MANAGEMENT);
  const tabs: [string, string][] = [
    ['users', 'users'],
    ['exams', 'exams'],
    ['questions', 'question-bank'],
    ['create-paper', 'create-paper'],
    ['papers', 'papers'],
    ['smart-import', 'smart-import'],
    ['eod-reports', 'eod'],
    ['analytics', 'analytics'],
    ['guidance', 'ai-guidance'],
    ['public-tests', 'public-tests'],
  ];
  for (const [tab, dest] of tabs) {
    eq(`?tab=${tab} → ${dest}`, consoleAdminPath('/dashboard/admin', q(`tab=${tab}`)), `${APP_MANAGEMENT}/${dest}`);
  }
  eq('platform tool: EPUB automation → overview, never the tool', consoleAdminPath('/dashboard/admin', q('tab=automation')), APP_MANAGEMENT);
  eq('platform tool: QuestMl ingest → overview', consoleAdminPath('/dashboard/admin', q('tab=questml')), APP_MANAGEMENT);
  eq('the automation page → overview', consoleAdminPath('/dashboard/admin/automation'), APP_MANAGEMENT);
  eq('the QuestMl page → overview', consoleAdminPath('/dashboard/admin/questml'), APP_MANAGEMENT);
  eq('biometric attendance (legacy-only) → overview', consoleAdminPath('/dashboard/admin/attendance'), APP_MANAGEMENT);
  eq(
    'the exam builder → the same builder inside App Management',
    consoleAdminPath('/dashboard/admin/exams/abc123/build'),
    `${APP_MANAGEMENT}/exams/abc123/build`,
  );
  eq(
    'the public-test builder → inside App Management',
    consoleAdminPath('/dashboard/admin/public-tests/t9/build/'),
    `${APP_MANAGEMENT}/public-tests/t9/build`,
  );
  eq(
    'an App Management address is left alone, query and all',
    consoleAdminPath(`${APP_MANAGEMENT}/users`, q('role=teacher')),
    `${APP_MANAGEMENT}/users?role=teacher`,
  );

  /* ══ 7. Public screens ═════════════════════════════════════════════════ */
  section('which screens are public');
  for (const p of ['/', '/login', '/login/admin', '/login/student', '/login/teacher', '/register', '/accept-invite', '/reset-password', '/account-unavailable']) {
    check(`${p} is public`, isPublicPath(p));
  }
  for (const p of ['/dashboard', '/dashboard/admin', APP_MANAGEMENT, '/dashboard/teacher', '/dashboard/parent', '/loginx']) {
    check(`${p} is not`, !isPublicPath(p));
  }

  /* ══ 8. Menus and explanations ═════════════════════════════════════════ */
  section('menus and explanations');
  eq('signed out → a single Home entry', roleMenu(null, false).map((m) => m.href), ['/']);
  // Teacher: the legacy navigation's seven tabs, plus the class-wise Question
  // Bank (2026-10), which had no menu entry and was reachable only by URL.
  check('the teacher menu keeps every legacy tab and adds the Question Bank', roleMenu('teacher', true).length === 8);
  check(
    'the teacher menu reaches the Question Bank',
    roleMenu('teacher', true).some((m) => m.href === '/dashboard/teacher?tab=bank'),
  );
  // Student (2026-10): the "Practice — coming soon" placeholder is gone, and the
  // real Timetable and Attendance pages are reachable.
  eq(
    'the student menu: exams, progress, results, timetable, attendance',
    roleMenu('student', true).map((m) => m.href),
    [
      '/dashboard/student?tab=exams',
      '/dashboard/student?tab=progress',
      '/dashboard/student?tab=results',
      '/dashboard/student/schedule',
      '/dashboard/student/attendance',
    ],
  );
  eq('a parent has one destination', roleMenu('parent', true).map((m) => m.href), ['/dashboard/parent']);
  eq('LEARNER_SCOPE → learner explanation', unavailableReasonFor('LEARNER_SCOPE'), 'learner');
  eq('TENANT_REQUIRED → not linked to an institute', unavailableReasonFor('TENANT_REQUIRED'), 'unattached');
  eq('ORG_DELETING → institute closing', unavailableReasonFor('ORG_DELETING'), 'closing');
  eq('anything else → no explanation screen', unavailableReasonFor('PERMISSION_DENIED'), null);

  /* ══ 8b. One backend, pointed at the legacy database ══════════════════ */
  section('a backend serving the LEGACY database at the organization address');
  {
    const { result, calls } = await resolve({
      platformLogin: ok(),
      platformContext: { status: 200, data: { organization: null, dataSource: 'legacy' } },
    });
    eq('an account it accepts is a legacy account (legacy screens)', sourceOf(result), 'legacy');
    eq('...served by the address that accepted it', result.ok ? field(result, 'base') : null, PLATFORM);
    check('...and no other system is asked', !calls.some((c) => c.includes('legacy/')));
  }
  {
    const refusalBody = {
      code: 'ORGANIZATION_ACCOUNT',
      status: 'organization-account',
      message: 'This account belongs to an organization. Sign in through your organization instead.',
    };
    const { result, calls } = await resolve({ platformLogin: { status: 403, data: refusalBody } });
    eq('an organization account refused by a legacy deployment → "belongs to an organization"', reasonOf(result), 'organization');
    eq('...in the server words', messageOf(result), refusalBody.message);
    eq('...and nothing else is tried', calls.length, 1);
  }
  {
    const { result } = await resolve({ platformLogin: ok(), platformContext: orgContext });
    eq('an organization account keeps the organization address', result.ok ? field(result, 'base') : null, PLATFORM);
    const other = await resolve({ platformLogin: missing, legacyLogin: ok() });
    eq('a legacy-system account keeps the legacy address', other.result.ok ? field(other.result, 'base') : null, LEGACY);
  }

  /* ══ 8c. Progress, reported — never deciding ══════════════════════════ */
  section('the sign-in reports its progress, and progress decides nothing');
  {
    const run = async (script: Script, bases?: { platform?: string; legacy?: string }) => {
      const { d, calls } = deps(script, bases);
      const steps: string[] = [];
      d.progress = (step) => steps.push(step);
      const result = await resolveLogin({ email: 'a@b.test', password: 'pw' }, d);
      return { result, calls, steps };
    };
    let r = await run({ platformLogin: ok(), platformContext: orgContext });
    eq('an organization account: verifying, then resolving', r.steps, ['verifying', 'resolving']);
    r = await run({ platformLogin: missing, legacyLogin: ok() });
    eq('a legacy account found by asking the second system: verifying, then resolving', r.steps, ['verifying', 'resolving']);
    eq('...and still a legacy session', sourceOf(r.result), 'legacy');
    r = await run({ platformLogin: wrong }, { legacy: '' });
    eq('one system, wrong password: only verifying', r.steps, ['verifying']);
    r = await run({ platformLogin: { status: 403, data: { status: 'pending' } } });
    eq('a refusal: only verifying', r.steps, ['verifying']);
    const { d } = deps({ platformLogin: ok(), platformContext: orgContext });
    d.progress = () => {
      throw new Error('display failed');
    };
    const survived = await resolveLogin({ email: 'a@b.test', password: 'pw' }, d);
    eq('a progress callback that throws cannot break a sign-in', sourceOf(survived), 'console');
  }

  /* ══ 8d. The organization hint belongs to the tab ═════════════════════ */
  section("an organization hint lives only as long as the tab that learned it");
  {
    const local = new Map<string, string>();
    const tab = new Map<string, string>();
    const store = (m: Map<string, string>) => ({
      getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
      setItem: (k: string, v: string) => void m.set(k, String(v)),
      removeItem: (k: string) => void m.delete(k),
      clear: () => m.clear(),
      key: (i: number) => [...m.keys()][i] ?? null,
      get length() {
        return m.size;
      },
    });
    const win = { localStorage: store(local), sessionStorage: store(tab), location: { search: '?org=lakeside' } };
    (globalThis as unknown as { window: unknown }).window = win;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const hint = require('../src/lib/tenant/orgHint') as typeof import('../src/lib/tenant/orgHint');
    eq('an address naming an organization is the hint', hint.getOrgHint(), 'lakeside');
    check('...kept for this tab (sessionStorage)', tab.get('orgHint') === 'lakeside');
    check('...and never for the whole browser (localStorage)', !local.has('orgHint'));
    win.location.search = '';
    eq('it survives the click away from that address', hint.getOrgHint(), 'lakeside');
    hint.forgetOrgHint();
    eq('forgotten on sign-out', hint.getOrgHint(), null);
    local.set('orgHint', 'previous-institute');
    eq("an older build's browser-wide copy is never read", hint.getOrgHint(), null);
    hint.forgetOrgHint();
    check('...and is removed when the hint is forgotten', !local.has('orgHint'));
  }

  /* ══ 9. Signing out ════════════════════════════════════════════════════ */
  section('signing out removes everything a session wrote');
  {
    const local = new Map<string, string>();
    const sessionStore = new Map<string, string>();
    const storage = (m: Map<string, string>) => ({
      getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
      setItem: (k: string, v: string) => void m.set(k, String(v)),
      removeItem: (k: string) => void m.delete(k),
      clear: () => m.clear(),
      key: (i: number) => [...m.keys()][i] ?? null,
      get length() {
        return m.size;
      },
    });
    (globalThis as unknown as { window: unknown }).window = {
      localStorage: storage(local),
      sessionStorage: storage(sessionStore),
    };
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const session = require('../src/lib/session') as typeof import('../src/lib/session');

    session.storeSession({ source: 'legacy', token: 'abc.def.ghi', refreshToken: 'r', user: { id: 'u1', role: 'admin' } });
    local.set('aiquestion_metadata', '{}');
    local.set('createPaperFlow_state', '{"formData":{}}');
    local.set('orgHint', 'lakeside');
    sessionStore.set('tenantContext:123', '{}');
    sessionStore.set('smartImport_questions', '[]');
    eq('a stored legacy session reads back as legacy', session.getAccountSource(), 'legacy');

    session.clearSessionStorage();
    for (const key of ['accessToken', 'refreshToken', 'user', 'accountSource', 'aiquestion_metadata', 'createPaperFlow_state']) {
      check(`"${key}" is gone`, !local.has(key));
    }
    check('sessionStorage is empty (context cache, import drafts)', sessionStore.size === 0);
    eq('no session → no source', session.getAccountSource(), null);
    check("an older build's browser-wide organization hint is gone too", !local.has('orgHint'));

    local.set('accessToken', 'abc.def.ghi');
    eq('a token from before sources existed is the organization system\'s', session.getAccountSource(), 'console');
    session.clearSessionStorage();

    // The address a session talks to: the one that accepted it, but only if
    // this build knows that address.
    process.env.NEXT_PUBLIC_API_BASE_URL = PLATFORM;
    process.env.NEXT_PUBLIC_LEGACY_API_BASE_URL = LEGACY;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const api = require('../src/lib/api') as typeof import('../src/lib/api');
    session.storeSession({ source: 'legacy', token: 'abc.def.ghi', user: { id: 'u2' }, base: PLATFORM });
    eq('a legacy account accepted at the organization address keeps talking to it', api.sessionApiBase(), PLATFORM);
    session.storeSession({ source: 'legacy', token: 'abc.def.ghi', user: { id: 'u2' }, base: 'https://elsewhere.example/api' });
    eq('an address this build does not know is ignored (falls back to the source default)', api.sessionApiBase(), LEGACY);
    session.storeSession({ source: 'console', token: 'abc.def.ghi', user: { id: 'u3' } });
    eq('no recorded address → the source default', api.sessionApiBase(), PLATFORM);
    session.clearSessionStorage();
    check('signing out forgets the recorded address', !local.has('accountApiBase'));
  }

  console.log('');
  if (failures) {
    console.error(`${failures} of ${checks} session routing checks FAILED.`);
    process.exit(1);
  }
  console.log(`All ${checks} session routing checks passed.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
