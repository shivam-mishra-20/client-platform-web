/**
 * Runtime branding — one organization's colours, name, logo and favicon applied
 * to a build that contains none of them.
 *
 * ── Why CSS custom properties and not a theme prop ──────────────────────────
 * The application is several hundred components deep and almost none of them
 * take a colour. Threading a theme object through would be a rewrite, and the
 * brief for this phase is explicitly not to rewrite. Custom properties reach
 * every descendant without any component knowing branding exists, and they can
 * be set once, on `documentElement`, from a single effect.
 *
 * ── Defaults are the existing palette, exactly ──────────────────────────────
 * Every token falls back to the value `globals.css` already ships. An
 * organization with no branding, or a deployment with no organization at all,
 * renders pixel-identically to today. Branding applies when someone configures
 * it, never as a side effect of this code existing.
 *
 * ── Derived tokens ──────────────────────────────────────────────────────────
 * An institute configures two or three colours, not eleven. The rest — hover
 * states, tints, the text colour that sits on the primary — are derived, so a
 * tenant cannot produce white-on-yellow by filling in a form. `readableOn()`
 * picks the foreground by relative luminance rather than by a brightness
 * guess, because the guess fails on saturated blues.
 */

import type { TenantBranding } from './types';
import { NEUTRAL_BRAND } from '../brand';

/** The palette `globals.css` defines. Kept here so a reset restores it exactly. */
export const DEFAULT_BRAND = {
  primary: '#A3B18A', // --sage-green
  cta: '#588157', // --moss-green
  accent: '#344E41', // --dark-olive
  surface: '#DAD7CD', // --beige-sand
  background: '#FAFAFA', // --bg-whitesmoke
} as const;

// Shared with client-platform-app. Validity, luminance, contrast-based
// foreground choice and shading must agree between the two clients, or the same
// institute is legible on one and not the other. Only the MATHS is shared — the
// output differs, because this writes CSS custom properties and the mobile
// client builds a theme object.
export { normalizeHex, luminance, readableOn, shade } from '@platform/client-core';
import { normalizeHex, readableOn, shade, rgbTriplet, contrastRatio } from '@platform/client-core';

export interface BrandTokens {
  [cssVariable: string]: string;
}

/**
 * The brand colour as TEXT on a light surface: the colour itself when it is
 * legible there, otherwise the same hue darkened until it is (WCAG AA, 4.5:1).
 *
 * An institute's primary is chosen for buttons and logos, not for 14px text on
 * a pale tint. A yellow or lime primary used directly as link or active-menu
 * text all but disappears; its darkened form keeps the institute's hue and is
 * readable. Exported so a test can assert the guarantee without a DOM.
 */
export function inkOn(color: string, surface = '#ffffff', target = 4.5): string {
  for (let step = 0; step <= 18; step++) {
    const candidate = step === 0 ? color : shade(color, -step * 0.05);
    if (contrastRatio(candidate, surface) >= target) return candidate;
  }
  return '#111111';
}

/**
 * The complete token set for a branding configuration.
 *
 * Pure, so it can be asserted on directly without a DOM.
 */
export function brandTokens(
  branding: TenantBranding | null | undefined,
  defaults: { primary: string; cta: string; accent: string } = DEFAULT_BRAND,
): BrandTokens {
  const primary = normalizeHex(branding?.primaryColor) ?? defaults.primary;
  const accent = normalizeHex(branding?.accentColor) ?? defaults.accent;
  const secondary = normalizeHex(branding?.secondaryColor) ?? defaults.cta;
  const soft = shade(primary, 0.88);
  const secondarySoft = shade(secondary, 0.88);

  return {
    '--brand-primary': primary,
    '--brand-primary-rgb': rgbTriplet(primary),
    '--brand-primary-hover': shade(primary, -0.15),
    '--brand-primary-soft': soft,
    '--brand-on-primary': readableOn(primary),
    // Derived, so every institute's colours stay legible whatever they are:
    //   ink     the primary as text on white AND on its own soft tint
    //   soft    a pale tint for selected rows, chips and icon tiles
    //   tint    the faintest wash, for the page canvas
    //   border  a tinted hairline for selected cards
    '--brand-ink': inkOn(primary, soft),
    '--brand-soft': soft,
    '--brand-tint': shade(primary, 0.95),
    '--brand-border': shade(primary, 0.6),

    '--brand-secondary': secondary,
    '--brand-secondary-rgb': rgbTriplet(secondary),
    '--brand-secondary-hover': shade(secondary, -0.15),
    '--brand-on-secondary': readableOn(secondary),
    '--brand-secondary-ink': inkOn(secondary, secondarySoft),
    '--brand-secondary-soft': secondarySoft,

    '--brand-accent': accent,
    '--brand-accent-rgb': rgbTriplet(accent),
    '--brand-on-accent': readableOn(accent),

    // The legacy names, repointed. Components that already use these — and
    // `globals.css`'s own `.bg-primary` / `.text-cta` utilities — become
    // tenant-aware without being edited.
    '--sage-green': primary,
    '--moss-green': secondary,
    '--dark-olive': accent,
  };
}

/**
 * Write the tokens onto `documentElement`, and set the tab title and favicon.
 *
 * Idempotent: applying twice with the same branding is a no-op, and applying
 * `null` restores the defaults rather than leaving the previous tenant's
 * colours behind. That reset matters on logout, when the next screen may belong
 * to a different organization or to none.
 */
/**
 * The tab title branding has chosen — and kept.
 *
 * Next's App Router re-renders the layout's static `<title>` on every
 * client-side navigation, which silently put the page default back over the
 * organization's name one click after sign-in. Branding owns the title, so it
 * holds it: whenever the head changes and the title is not the chosen one, it
 * is put back. Nothing else in the application writes the title.
 */
let heldTitle: string | null = null;
let titleObserver: MutationObserver | null = null;

function holdTitle(title: string): void {
  heldTitle = title;
  if (document.title !== title) document.title = title;
  if (!titleObserver && typeof MutationObserver !== 'undefined') {
    titleObserver = new MutationObserver(() => {
      if (heldTitle && document.title !== heldTitle) document.title = heldTitle;
    });
    titleObserver.observe(document.head, { subtree: true, childList: true, characterData: true });
  }
}

export interface ApplyBrandingOptions {
  /**
   * The palette when the organization chose no colours. `legacy` (the default)
   * is the original sage/moss/olive and is used only for legacy sessions;
   * organization and public screens pass `neutral`, so an institute that has
   * configured nothing is never painted in another institute's colours.
   */
  palette?: 'legacy' | 'neutral';
  /** The tab title when neither branding nor organization name gives one. */
  fallbackTitle?: string | null;
  /** The favicon when the branding has none. Null leaves the page default. */
  fallbackFavicon?: string | null;
}

export function applyBranding(
  branding: TenantBranding | null | undefined,
  organizationName?: string | null,
  options: ApplyBrandingOptions = {},
): void {
  if (typeof document === 'undefined') return;

  const tokens = brandTokens(branding, options.palette === 'neutral' ? NEUTRAL_BRAND : DEFAULT_BRAND);
  const root = document.documentElement;
  for (const [name, value] of Object.entries(tokens)) {
    root.style.setProperty(name, value);
  }

  // A data attribute rather than a class: it is what an end-to-end test can
  // read to prove which tenant a page is painted for, and it costs nothing.
  root.setAttribute('data-brand', normalizeHex(branding?.primaryColor) ? 'tenant' : 'default');

  const appName = (branding?.appName || organizationName || '').trim();
  if (appName) {
    holdTitle(appName);
    root.setAttribute('data-org-name', appName);
  } else {
    root.removeAttribute('data-org-name');
    if (options.fallbackTitle) holdTitle(options.fallbackTitle);
  }

  // A previous organization's icon must not outlive it: with no favicon of its
  // own, the link this function created is REMOVED, which puts the page's
  // default icon back, rather than left pointing at someone else's logo.
  const favicon = branding?.faviconUrl || branding?.logoUrl || options.fallbackFavicon || null;
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"][data-brand]');
  if (favicon) {
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      link.setAttribute('data-brand', 'tenant');
      document.head.appendChild(link);
    }
    link.href = favicon;
  } else if (link) {
    link.remove();
  }
}
