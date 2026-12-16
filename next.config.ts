import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// The Content-Security-Policy is NOT here: it carries a fresh script nonce on
// every response, so src/middleware.ts sets it (policy in src/lib/csp.ts).
// These are the headers that are the same for every response.
const SECURITY_HEADERS = [
  // The CSP's frame-ancestors (middleware), for browsers that predate it.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Not `no-referrer`: YouTube's embedded player refuses to play without the
  // embedding page's origin. Cross-origin requests get the origin only.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Nothing here uses the camera, microphone or location. Payments only inside
  // Cashfree's checkout frames (Subscription & billing → Pay now / auto-pay).
  { key: "Permissions-Policy", value: 'camera=(), microphone=(), geolocation=(), payment=(self "https://*.cashfree.com"), usb=()' },
  // HTTPS-only, for production builds (browsers ignore it over plain http).
  // No includeSubDomains/preload: those commit every subdomain of whichever
  // domain this is deployed on, which is the domain owner's decision.
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]),
];

/**
 * The app-design preview (public/design-preview) is the mobile app's own web
 * export, framed by the Design Studio on THIS origin — see
 * client-platform-app/scripts/export-design-preview.js. It is the one thing
 * here that may be framed, and only by this site. Its scripts are static files
 * with no nonce, so it gets its own policy instead of the per-request one
 * (the middleware skips it): scripts from this origin only, no network beyond
 * it, no forms, and framed by nobody else.
 */
const DESIGN_PREVIEW_HEADERS = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self' data:",
      "img-src 'self' data: blob:",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'none'",
      "frame-ancestors 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      // Later entries win for the same key: only the preview may be framed.
      { source: "/design-preview/:path*", headers: DESIGN_PREVIEW_HEADERS },
    ];
  },
  /** The preview is a single-page export: its routes are all its index.html. */
  async rewrites() {
    return [
      { source: "/design-preview", destination: "/design-preview/index.html" },
      { source: "/design-preview/design-studio/:path*", destination: "/design-preview/index.html" },
    ];
  },
  /**
   * Overridable only so an end-to-end build can run beside a developer's
   * `next dev` without overwriting the `.next` that server is using. Unset in
   * every real build, so this is `.next` as always.
   */
  distDir: process.env.NEXT_DIST_DIR || ".next",
  /**
   * `@platform/client-core` is vendored into this repository at
   * `vendor/client-core` and installed from there (`file:./vendor/client-core`),
   * so npm symlinks it to a path INSIDE the project root.
   *
   * This used to be `file:../platform-client-core` — a sibling repo that exists
   * only on a developer machine. Turbopack will not follow a resolution out of
   * the project root, so the root was widened to the parent directory to make
   * that symlink reachable. On Vercel the parent directory holds no such
   * sibling, and the build failed with "Can't resolve '@platform/client-core'"
   * on every file that imports it.
   *
   * The root is the project itself again. Nothing resolves outside it.
   */
  turbopack: {
    root: __dirname,
  },
  transpilePackages: ["@platform/client-core"],
  typescript: {
    // Always false for a real build. A side-by-side end-to-end build
    // (NEXT_DIST_DIR set) skips Next's in-build check only because Next 15.5
    // generates its route validator with a wrong relative path under a custom
    // distDir (`../../app/…` for `src/app`); those runs type-check with
    // `tsc --noEmit` separately.
    ignoreBuildErrors: Boolean(process.env.NEXT_DIST_DIR),
  },
  typedRoutes: false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "storage.googleapis.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "firebasestorage.googleapis.com",
        pathname: "/**",
      },
      {
        protocol: "http",
        hostname: "localhost",
        port: "5000",
        pathname: "/uploads/**",
      },
    ],
  },
};

export default nextConfig;

