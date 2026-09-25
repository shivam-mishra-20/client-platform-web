/**
 * Whose name is on the screen when no organization says otherwise.
 *
 * ── Two fallbacks, never mixed ──────────────────────────────────────────────
 *   LEGACY_PROFILE    the legacy source's own identity. Used ONLY for a session
 *                     that signed in against the legacy source, where the old
 *                     screens have always shown it. Configured by
 *                     NEXT_PUBLIC_LEGACY_BRAND_*; the defaults are exactly what
 *                     those screens showed before this existed, so they render
 *                     unchanged.
 *   PLATFORM_PROFILE  a neutral identity for public screens that cannot tell
 *                     which organization they are serving, and for an
 *                     organization that has configured nothing.
 *
 * An organization account never falls back to the legacy profile. That is the
 * rule this file exists to keep: before it, every screen that could not find an
 * organization painted Abhigyan's name, logo and green — so a different
 * institute's administrator saw Abhigyan's logo beside their own name.
 *
 * `process.env.NEXT_PUBLIC_*` is written out literally on purpose: Next inlines
 * only static references at build time.
 */

export interface BrandProfile {
  name: string;
  tagline: string | null;
  logoUrl: string | null;
  faviconUrl: string | null;
  /** The browser tab title when nothing more specific applies. */
  title: string;
}

const text = (value: string | undefined) => (value ?? '').trim();

export const LEGACY_PROFILE: BrandProfile = {
  name: text(process.env.NEXT_PUBLIC_LEGACY_BRAND_NAME) || 'Abhigyan Gurukull',
  tagline: text(process.env.NEXT_PUBLIC_LEGACY_BRAND_TAGLINE) || 'Tree of Knowledge',
  logoUrl: text(process.env.NEXT_PUBLIC_LEGACY_BRAND_LOGO) || '/logo.png',
  faviconUrl: text(process.env.NEXT_PUBLIC_LEGACY_BRAND_LOGO) || '/logo.png',
  title: 'Exam Portal',
};

export const PLATFORM_PROFILE: BrandProfile = {
  name: text(process.env.NEXT_PUBLIC_PLATFORM_NAME) || 'Learning Portal',
  tagline: text(process.env.NEXT_PUBLIC_PLATFORM_TAGLINE) || null,
  logoUrl: null,
  faviconUrl: '/brand-mark.svg',
  title: text(process.env.NEXT_PUBLIC_PLATFORM_NAME) || 'Learning Portal',
};

/**
 * The palette for organization and public screens when an organization has not
 * chosen colours. Deliberately nobody's brand. The legacy palette (sage, moss,
 * olive) stays the default for legacy sessions only — see tenant/branding.ts.
 */
export const NEUTRAL_BRAND = {
  primary: '#4F46E5',
  cta: '#0EA5E9',
  accent: '#0F172A',
  surface: '#E2E8F0',
  background: '#F8FAFC',
} as const;

/** Up to two initials, for an organization that has no logo. */
export function monogramOf(name: string | null | undefined): string {
  const initials = String(name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
  return initials || '•';
}
