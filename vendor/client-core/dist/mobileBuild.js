"use strict";
/**
 * The rules that decide whether an organization can become a mobile app.
 *
 * ── THIS FILE IS A MIRROR ───────────────────────────────────────────────────
 * The source of truth is `central-be/src/core/platform/mobileBuildRules.ts`.
 * Everything below the header is a byte-for-byte copy of that file, and
 * `npm run safety:mobile-rules` in central-be fails if the two ever differ.
 * Edit either one and copy it across; do not let them drift.
 *
 * ── Why a mirror and not a shared import ────────────────────────────────────
 * Two places need to answer "is this configuration buildable":
 *
 *   · `client-platform-app/config/resolve.js`, at BUILD time, where the answer
 *     decides whether `expo prebuild` produces a binary at all;
 *   · `central-be`, when the console asks whether an organization is ready,
 *     and when it generates that organization's build configuration.
 *
 * If those two disagree, the console reports READY for a build that then fails
 * — or worse, refuses one that would have succeeded, and somebody edits the
 * configuration until the console is happy and the app is wrong. The failure
 * is silent in both directions.
 *
 * The backend imported this package briefly, and that broke its production
 * container: this is a SIBLING GIT REPOSITORY, so `file:../platform-client-core`
 * resolves on a developer's machine and in no container, and the backend's
 * `esbuild --packages=external` deferred the failure to `node dist/server.js`.
 * A server must be installable from its own checkout alone, so it keeps its own
 * copy and the drift check holds the guarantee the import used to.
 *
 * The clients genuinely need it HERE — `config/resolve.js` runs inside the Expo
 * config loader, with no network and no server to ask.
 *
 * What does NOT live here is anything environmental: file existence needs `fs`
 * and a checkout, and the server has neither. That check stays in the app,
 * alongside the native-project guard, and the server checks that an asset URL
 * is RECORDED rather than that a file is present.
 *
 * No Node APIs, no React, no fetch — this module has to load in the Expo
 * config loader, in Express, and in a plain `tsc` test run.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_PALETTE = exports.SUPPORTED_AUTH_ROLES = exports.BRAND_ROLES = exports.RECONCILED_FIELDS = exports.SELECTABLE_BUILD_PROFILES = exports.PENDING_PREFIX = exports.SLUG_PATTERN = exports.LOOPBACK_PATTERN = exports.HEX_COLOR_PATTERN = exports.SCHEME_PATTERN = exports.PACKAGE_PATTERN = void 0;
exports.isPendingValue = isPendingValue;
exports.isValidPackageId = isValidPackageId;
exports.isValidScheme = isValidScheme;
exports.isValidHexColor = isValidHexColor;
exports.isValidSlug = isValidSlug;
exports.hostOfUrl = hostOfUrl;
exports.isLoopbackHost = isLoopbackHost;
exports.slugifyOrgName = slugifyOrgName;
exports.parseBuildProfile = parseBuildProfile;
exports.validateMobileIdentity = validateMobileIdentity;
exports.mobileBuildStatus = mobileBuildStatus;
exports.reconcileMobileBuild = reconcileMobileBuild;
exports.resolveBrandConfig = resolveBrandConfig;
/* ══════════════════════════════════════════════════════════════════════════
   Predicates — one definition each
   ══════════════════════════════════════════════════════════════════════════ */
/** Reverse-DNS, at least two segments, lowercase. What both stores accept. */
exports.PACKAGE_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
/** A URL scheme the OS will route: a letter, then letters/digits/+/-/. */
exports.SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*$/;
exports.HEX_COLOR_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
/**
 * Hosts that resolve to the machine running the code.
 *
 * `10.0.2.2` is included because it is the Android emulator's alias for its
 * host — correct in development, meaningless on a real device.
 */
exports.LOOPBACK_PATTERN = /^(127\.0\.0\.1|localhost|\[?::1\]?|0\.0\.0\.0|10\.0\.2\.2)$/i;
/** A kebab-case organization slug. */
exports.SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/**
 * Marks a value that is deliberately not real yet.
 *
 * An organization id is minted at provisioning, so it genuinely cannot be
 * known while an institute is being set up. `pending:` says "not real on
 * purpose": development builds accept it, anything that ships refuses it.
 */
exports.PENDING_PREFIX = 'pending:';
function isPendingValue(value) {
    return typeof value === 'string' && value.startsWith(exports.PENDING_PREFIX);
}
function isValidPackageId(value) {
    return typeof value === 'string' && exports.PACKAGE_PATTERN.test(value);
}
function isValidScheme(value) {
    return typeof value === 'string' && exports.SCHEME_PATTERN.test(value);
}
function isValidHexColor(value) {
    return typeof value === 'string' && exports.HEX_COLOR_PATTERN.test(value);
}
function isValidSlug(value) {
    return typeof value === 'string' && exports.SLUG_PATTERN.test(value) && value.length <= 60;
}
/** The host part of a URL, or '' when there is not one. */
function hostOfUrl(url) {
    const m = url.match(/^[a-z]+:\/\/([^/:]+)/i);
    return m ? m[1] : '';
}
function isLoopbackHost(host) {
    return exports.LOOPBACK_PATTERN.test(host);
}
/**
 * A URL-safe slug from an institute's name.
 *
 * Shared so the console's preview, the backend's derivation and the app's
 * registry key cannot produce three different answers for one name.
 */
function slugifyOrgName(name) {
    return name
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^\w\s-]/g, '')
        .trim()
        .replace(/[\s_]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60);
}
/**
 * The profiles an operator may actually choose, and what they mean.
 *
 * `development` is absent on purpose. It tolerates a missing API address and a
 * `pending:` organization id — states that exist only while an institute is
 * half-provisioned — and an installable artifact produced from one of those is
 * an app that cannot reach anything, handed to somebody as though it could.
 *
 * `preview` is the internal-testing build: it still refuses a loopback address
 * and a pending id, so every rule that catches a real mistake stays on. The
 * single rule it relaxes is the transport one, which is what lets a tester
 * point a build at a server on the office network that has no certificate.
 */
exports.SELECTABLE_BUILD_PROFILES = ['production', 'preview'];
/**
 * Read a profile from an untrusted string.
 *
 * Falls back to `production` rather than throwing, and `production` is the
 * STRICTEST of the two — so a malformed value, a stale client or a typo can
 * only ever tighten the rules. A parser that defaulted the other way would let
 * a query string relax them.
 */
function parseBuildProfile(value) {
    const text = String(value ?? '').trim().toLowerCase();
    return exports.SELECTABLE_BUILD_PROFILES.includes(text)
        ? text
        : 'production';
}
const text = (value) => (typeof value === 'string' ? value.trim() : '');
/**
 * Every field-level reason this configuration could not build.
 *
 * Returns a list rather than the first failure: somebody finalizing an
 * organization should see all six missing values at once, not discover them
 * one save at a time.
 */
function validateMobileIdentity(input, profile = 'production') {
    const issues = [];
    const fail = (field, message) => issues.push({ field, message });
    const shipped = profile === 'preview' || profile === 'production';
    // ── Identity ─────────────────────────────────────────────────────────────
    const orgId = text(input.orgId);
    if (!orgId) {
        fail('orgId', 'The organization id is required — the app cannot brand itself before sign-in without it.');
    }
    else if (isPendingValue(orgId) && shipped) {
        fail('orgId', `Still "${orgId}". This organization has not been provisioned yet, so there is no id to build ` +
            `against. A ${profile} build cannot carry the placeholder.`);
    }
    const slug = text(input.slug);
    if (!slug)
        fail('slug', 'A slug is required.');
    else if (!isValidSlug(slug))
        fail('slug', `"${slug}" is not a valid slug (lowercase, digits and hyphens).`);
    if (!text(input.appName))
        fail('appName', 'An app name is required — it is the home-screen label.');
    if (!text(input.tagline))
        fail('tagline', 'A tagline is required — it is shown under the name on launch.');
    // ── Native identity ──────────────────────────────────────────────────────
    const androidPackage = text(input.androidPackage);
    if (!androidPackage)
        fail('androidPackage', 'An Android package name is required.');
    else if (!isValidPackageId(androidPackage)) {
        fail('androidPackage', `"${androidPackage}" is not a valid Android applicationId (lowercase reverse-DNS, at least two segments).`);
    }
    const iosBundleId = text(input.iosBundleId);
    if (!iosBundleId)
        fail('iosBundleId', 'An iOS bundle identifier is required.');
    else if (!isValidPackageId(iosBundleId)) {
        fail('iosBundleId', `"${iosBundleId}" is not a valid iOS bundle identifier.`);
    }
    const scheme = text(input.scheme);
    if (!scheme)
        fail('scheme', 'A deep-link scheme is required.');
    else if (!isValidScheme(scheme))
        fail('scheme', `"${scheme}" is not a usable deep-link scheme.`);
    // ── Colours ──────────────────────────────────────────────────────────────
    const colours = [
        ['primaryColor', 'Primary colour'],
        ['secondaryColor', 'Secondary colour'],
        ['accentColor', 'Accent colour'],
        ['backgroundColor', 'Background colour'],
    ];
    for (const [key, label] of colours) {
        const value = text(input[key]);
        if (!value)
            fail(String(key), `${label} is required.`);
        else if (!isValidHexColor(value))
            fail(String(key), `"${value}" is not a hex colour.`);
    }
    // ── The address ──────────────────────────────────────────────────────────
    const apiBaseUrl = text(input.apiBaseUrl);
    if (!apiBaseUrl) {
        if (shipped) {
            fail('apiBaseUrl', `A ${profile} build must have an API address. There is deliberately no default: a shipped ` +
                'app that quietly points at localhost points at the phone it is running on.');
        }
    }
    else {
        if (!/^https?:\/\//i.test(apiBaseUrl)) {
            fail('apiBaseUrl', `"${apiBaseUrl}" must start with http:// or https://`);
        }
        const host = hostOfUrl(apiBaseUrl);
        if (shipped && isLoopbackHost(host)) {
            fail('apiBaseUrl', `"${host}" is a loopback address. On a device that is the device itself, so a ${profile} ` +
                'build pointed there can never reach anything.');
        }
        if (profile === 'production' && /^http:\/\//i.test(apiBaseUrl)) {
            fail('apiBaseUrl', 'A production build must use https.');
        }
        if (!/\/(?:platform-)?api$/.test(apiBaseUrl)) {
            fail('apiBaseUrl', `"${apiBaseUrl}" should end with /platform-api (or /api on a host that serves only the platform) — the suffix is part of the base, not something the client appends.`);
        }
    }
    // ── Assets ───────────────────────────────────────────────────────────────
    if (input.assetsPresent === false) {
        const missing = input.missingAssets?.length ? input.missingAssets.join(', ') : 'one or more';
        fail('assets', `Native assets are not ready: ${missing}. They are bundled at build time and cannot be added later.`);
    }
    return issues;
}
/**
 * The status, derived from the same issues a build would raise.
 *
 * `NOT_CONFIGURED` is distinguished from `INCOMPLETE` on purpose: "nobody has
 * touched this yet" and "somebody tried and it is wrong" are different pieces
 * of operational news, and a queue that shows them identically hides the
 * second.
 */
function mobileBuildStatus(input, issues) {
    if (issues.length === 0)
        return 'READY';
    const started = Boolean(text(input.androidPackage) || text(input.iosBundleId) || text(input.scheme));
    return started ? 'INCOMPLETE' : 'NOT_CONFIGURED';
}
/** The fields whose disagreement changes what the built app is or does. */
exports.RECONCILED_FIELDS = [
    'orgId',
    'slug',
    'appName',
    'tagline',
    'androidPackage',
    'iosBundleId',
    'scheme',
    'apiBaseUrl',
    'primaryColor',
    'secondaryColor',
    'accentColor',
    'backgroundColor',
];
/**
 * Where the organization record and a build configuration disagree.
 *
 * The comparison is deliberately narrow: it covers what ends up baked into a
 * binary or shown before sign-in, and nothing else. A field absent from BOTH
 * sides is not a mismatch — it is a gap the validator already reports, and
 * counting it twice would make an unconfigured organization look like a
 * conflict.
 */
function reconcileMobileBuild(organization, build) {
    const mismatches = [];
    for (const field of exports.RECONCILED_FIELDS) {
        const expected = text(organization[field]);
        const actual = text(build[field]);
        if (!expected && !actual)
            continue;
        // Colours and identifiers are compared case-insensitively: `#4F46E5` and
        // `#4f46e5` are the same colour, and treating them as a conflict would
        // teach people to ignore the report.
        if (expected.toLowerCase() !== actual.toLowerCase()) {
            mismatches.push({ field: String(field), expected, actual });
        }
    }
    return mismatches;
}
exports.BRAND_ROLES = ['student', 'teacher', 'parent'];
/**
 * Roles that the PLATFORM can actually authenticate today.
 *
 * All three, as of 2026-09-23. `parent` became supported when the backend
 * gained what it needs: a `parent` user role, a tenant-scoped GuardianLink
 * between a parent and each ward, ward matching by institute-issued student
 * code plus the ward's registered phone, administrator verification before any
 * access, and a default-deny guard that confines a parent token to the parent
 * endpoints (core/guardians, middlewares/authMiddleware).
 *
 * Removing a role from this list turns it off everywhere at once: the mobile
 * role selector, the admin editor and the preview all read it.
 */
exports.SUPPORTED_AUTH_ROLES = ['student', 'teacher', 'parent'];
/**
 * The neutral palette. Belongs to no customer.
 *
 * Shared with the app's `DEFAULT_BRAND`, which is why the values are repeated
 * rather than imported: this module has no dependencies by design, and the
 * drift check is what keeps the two honest.
 */
exports.DEFAULT_PALETTE = {
    primaryColor: '#4F46E5',
    secondaryColor: '#0EA5E9',
    accentColor: '#1E293B',
    backgroundColor: '#05070C',
    splashBackgroundColor: '#05070C',
    successColor: '#059669',
    warningColor: '#D97706',
    dangerColor: '#DC2626',
};
function colour(value, fallback) {
    const candidate = text(value);
    if (!candidate)
        return fallback;
    const hex = candidate.startsWith('#') ? candidate : '#' + candidate;
    // Expanded here rather than left short, so every consumer receives the same
    // six-digit form and nothing downstream has to handle both.
    if (/^#[0-9a-fA-F]{3}$/.test(hex)) {
        return ('#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3]).toUpperCase();
    }
    return exports.HEX_COLOR_PATTERN.test(hex) ? hex.toUpperCase() : fallback;
}
/**
 * Trim, collapse whitespace and cap.
 *
 * Copy reaches a phone screen, so length is a layout concern rather than a
 * validation one — a 400-character tagline is not invalid, it is a broken
 * screen. Capping is the honest fix; refusing would just move the problem to
 * an administrator who cannot see why.
 */
function line(value, max, fallback = '') {
    const cleaned = text(value).replace(/\s+/g, ' ');
    if (!cleaned)
        return fallback;
    return cleaned.length > max ? cleaned.slice(0, max).trimEnd() : cleaned;
}
/** A short form of the name, for a tab bar or a mark. */
function shortenName(name) {
    const words = name.split(/\s+/).filter(Boolean);
    if (words.length <= 1)
        return name;
    // Two words is already short; more than two and the first two carry it.
    return words.length === 2 ? name : words.slice(0, 2).join(' ');
}
/**
 * Resolve an organization's brand input into the complete configuration.
 *
 * Pure, total and idempotent: the same input always produces the same output,
 * missing fields become documented defaults rather than blanks, and resolving
 * an already-resolved config changes nothing. That is what lets the build, the
 * app and the preview run it independently and agree.
 */
function resolveBrandConfig(input) {
    const source = input ?? {};
    const appName = line(source.appName, 60, 'Learning Platform');
    const tagline = line(source.tagline, 90);
    const p = source.palette ?? {};
    const palette = {
        primaryColor: colour(p.primaryColor, exports.DEFAULT_PALETTE.primaryColor),
        secondaryColor: colour(p.secondaryColor, exports.DEFAULT_PALETTE.secondaryColor),
        accentColor: colour(p.accentColor, exports.DEFAULT_PALETTE.accentColor),
        backgroundColor: colour(p.backgroundColor, exports.DEFAULT_PALETTE.backgroundColor),
        splashBackgroundColor: colour(p.splashBackgroundColor, 
        // Falls back to the app background rather than to a constant: an
        // institute that set one dark base meant both, and a launch image in a
        // different black than the screen it hands over to is a visible seam.
        colour(p.backgroundColor, exports.DEFAULT_PALETTE.splashBackgroundColor)),
        successColor: colour(p.successColor, exports.DEFAULT_PALETTE.successColor),
        warningColor: colour(p.warningColor, exports.DEFAULT_PALETTE.warningColor),
        dangerColor: colour(p.dangerColor, exports.DEFAULT_PALETTE.dangerColor),
    };
    const c = source.authCopy ?? {};
    // Closed unless the organization opened it. Public registration writes new
    // accounts into a tenant, so it is something an institute switches ON — an
    // organization that never answered the question must not be taking sign-ups
    // because a default answered it for them.
    const registrationPolicy = source.registrationPolicy === 'open' || source.registrationPolicy === 'approval'
        ? source.registrationPolicy
        : 'invite';
    const authCopy = {
        // The default names the institute rather than the product. "Welcome to
        // Client Platform" is the single most damaging string a white-label app
        // can ship, and the way it ships is as a fallback nobody reviewed.
        welcomeTitle: line(c.welcomeTitle, 70, appName ? `Welcome to ${appName}` : 'Welcome'),
        welcomeSubtitle: line(c.welcomeSubtitle, 140, 'Your classes, exams and results — all in one place.'),
        loginMessage: line(c.loginMessage, 140, 'Sign in to continue.'),
        registerMessage: line(c.registerMessage, 140, registrationPolicy === 'invite'
            ? 'Accounts here are created by your institute.'
            : 'Create your account to get started.'),
        supportEmail: line(c.supportEmail, 120),
        supportPhone: line(c.supportPhone, 40),
    };
    const asked = source.roles ?? {};
    const wants = (role) => Array.isArray(asked)
        ? asked.includes(role)
        : asked[role] === true;
    // Student is not optional, and this is the line that enforces it rather
    // than the comment that used to. An app whose organization switched off
    // every role has nobody who can sign in, and producing that silently is
    // worse than ignoring one setting.
    const requested = exports.BRAND_ROLES.filter((role) => role === 'student' || wants(role));
    return {
        appName,
        shortName: line(source.shortName, 24, shortenName(appName)),
        tagline,
        palette,
        authCopy,
        roles: requested.filter((role) => exports.SUPPORTED_AUTH_ROLES.includes(role)),
        unsupportedRoles: requested.filter((role) => !exports.SUPPORTED_AUTH_ROLES.includes(role)),
        registrationPolicy,
    };
}
//# sourceMappingURL=mobileBuild.js.map