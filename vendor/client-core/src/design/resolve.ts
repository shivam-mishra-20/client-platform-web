/**
 * A template plus an organization's overrides → every token a screen paints.
 *
 * ── Authored in, guaranteed out ─────────────────────────────────────────────
 * A template author writes a handful of seed colours. What a screen needs is
 * many more — the ink on a primary button, brand-coloured text on a card, a
 * progress fill that shows against its track, the active state of a dark
 * navigation bar — and each of those has its own contrast job. They are
 * DERIVED here, exactly as `skin.ts` derives the live app's brand tokens: start
 * from the authored colour and walk it in 4% steps until its contract holds.
 * A colour that already passes is returned untouched, so a template looks the
 * way it was designed; an organization's pale or near-black brand is deepened
 * or lifted until it reads, so no override can make the app illegible.
 *
 * Dark palettes run the same contracts with the walk reversed (text is lifted
 * toward white instead of deepened toward black), and translucent glass is
 * checked against what it actually composites over, not against its own
 * colour.
 *
 * ── Pure ────────────────────────────────────────────────────────────────────
 * No React Native. `npm run verify:design` runs this over every template, in
 * every mode it supports, with hostile overrides.
 */

import { alpha, contrastRatio, luminance, mix, normalizeHex, shade } from '../color';
import { DESIGN_STATUS as STATUS, SUBJECT_TONES, type SubjectTone } from './tones';
import type {
  AppearancePreference,
  ComponentVariants,
  Corner,
  DesignOverrides,
  DesignTemplate,
  FontKey,
  LayoutVariants,
  ScreenConfigs,
  SeedPalette,
  SurfaceTokens,
  TemplateMeta,
  Weight,
} from './schema';

export type Mode = 'light' | 'dark';

/** WCAG AA body text. */
export const TEXT_CONTRAST = 4.5;
/** WCAG 1.4.11 — boundaries, focus rings, progress fills, chart marks. */
export const UI_CONTRAST = 3;
/** A filled control must at least be visible against the page. */
export const FILL_SEPARATION = 1.4;

export interface ResolvedColors {
  mode: Mode;
  canvas: string;
  surface: string;
  surfaceAlt: string;
  /** What a card actually paints: `surface`, or a translucent `rgba()` for glass. */
  card: string;
  /** For glass: the opaque colours a card can end up as, over each backdrop. */
  cardComposites: string[];

  text: string;
  textSecondary: string;
  /** Timestamps and placeholders — still 4.5:1 everywhere it is drawn. */
  textMuted: string;
  /** Decoration only. */
  border: string;
  /** A control a person has to find — 3:1. */
  borderStrong: string;
  /** Inactive progress tracks. */
  track: string;

  primary: string;
  onPrimary: string;
  primaryText: string;
  primaryStroke: string;
  primarySoft: string;

  accent: string;
  onAccent: string;
  accentText: string;
  accentStroke: string;
  accentSoft: string;

  /** A deep band for headers and heroes. */
  inverse: string;
  onInverse: string;
  inverseMuted: string;
  /** A decorative stroke (rule, ring) on the band — 3:1. */
  inverseAccent: string;
  /** A filled active state ON the band (a pill, a chip) — 3:1 against it, with its own ink. */
  bandIndicator: string;
  onBandIndicator: string;

  gradient: [string, string];
  onGradient: string;
  backdrop: string[];

  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;

  nav: string;
  navText: string;
  /** A filled active indicator (a pill, a box) — 3:1 against the bar. */
  navIndicator: string;
  onNavIndicator: string;
  /** Active state drawn as text/icon colour alone. */
  navActiveText: string;
  /** A quiet active wash, with its own readable ink. */
  navSoft: string;
  onNavSoft: string;

  chart: string[];
  subjects: SubjectTone[];
  /** Hex the shadow is cast in; the renderer applies the alpha. */
  shadow: string;
  statusBar: 'light' | 'dark';
}

export const TYPE_ROLES = [
  'display',
  'title',
  'heading',
  'subheading',
  'body',
  'bodyStrong',
  'small',
  'label',
  'overline',
  'caption',
  'stat',
  'button',
  'nav',
  'question',
  'option',
  'timer',
] as const;
export type TypeRole = (typeof TYPE_ROLES)[number];

export interface TypeSpec {
  face: FontKey;
  weight: Weight;
  size: number;
  lineHeight: number;
  tracking: number;
  upper: boolean;
  italic: boolean;
  tabular: boolean;
}

export interface Corners {
  tl: number;
  tr: number;
  br: number;
  bl: number;
}

export interface ResolvedDesign {
  id: string;
  version: string;
  meta: TemplateMeta;
  mode: Mode;
  /** The modes this template can be shown in. */
  modes: Mode[];
  color: ResolvedColors;
  type: Record<TypeRole, TypeSpec>;
  space: {
    gutter: number;
    gap: number;
    cardPad: number;
    section: number;
    xs: number;
    sm: number;
    md: number;
    lg: number;
  };
  shape: { card: Corners; hero: Corners; control: number; chip: number; icon: Corners; sheet: number };
  surface: Required<SurfaceTokens>;
  components: ComponentVariants;
  layout: LayoutVariants;
  screens: ScreenConfigs;
  /** The overrides that were applied, after validation. */
  overrides: DesignOverrides;
  /**
   * Tokens the derivation had to move away from the authored or overridden
   * colour, by name. Empty for a template shown as designed is the norm; the
   * verify script reports it so a template author sees what was corrected.
   */
  adjusted: string[];
}

/* ══════════════════════════════════════════════════════════════════════════
   COLOUR ARITHMETIC
   ══════════════════════════════════════════════════════════════════════════ */

const WHITE = '#ffffff';

function isDarkColor(hex: string): boolean {
  return luminance(hex) < 0.18;
}

/**
 * Walk a colour toward black (-1) or white (+1) in 4% steps until `ok` holds.
 * The first passing colour wins, so a colour that already passes is returned
 * exactly as it came in.
 */
function walk(color: string, direction: -1 | 1, ok: (candidate: string) => boolean): string {
  for (let step = 0; step <= 25; step++) {
    const candidate = step === 0 ? color : shade(color, direction * step * 0.04);
    if (ok(candidate)) return candidate;
  }
  return direction < 0 ? '#000000' : WHITE;
}

/** Text and strokes prefer to move AWAY from the surfaces they sit on. */
function directionAwayFrom(surfaces: string[]): -1 | 1 {
  const mean = surfaces.reduce((sum, s) => sum + luminance(s), 0) / surfaces.length;
  return mean > 0.3 ? -1 : 1;
}

/**
 * The nearest colour to `color` — in either direction — for which `ok` holds.
 *
 * A single direction is not enough: muted text on a mid-tone band, or a
 * near-black brand on a dark page, can only pass by moving the "unexpected"
 * way, and a one-way walk would run to its end and return a colour that still
 * fails. Both directions are tried step by step; the first pass wins, and on
 * a tie the direction away from the surfaces does.
 */
function nearest(color: string, preferred: -1 | 1, ok: (candidate: string) => boolean): string {
  if (ok(color)) return color;
  for (let step = 1; step <= 25; step++) {
    const first = shade(color, preferred * step * 0.04);
    if (ok(first)) return first;
    const second = shade(color, -preferred * step * 0.04);
    if (ok(second)) return second;
  }
  return walk(color, preferred, ok);
}

/** `color`, moved only as far as it must to reach `min`:1 on every surface. */
function ensure(color: string, surfaces: string[], min: number): string {
  return nearest(color, directionAwayFrom(surfaces), (c) => surfaces.every((s) => contrastRatio(c, s) >= min));
}

/** The better of two inks on a fill, and how well it reads. */
export function bestInk(fill: string, inks: [string, string]): { ink: string; ratio: number } {
  const a = contrastRatio(fill, inks[0]);
  const b = contrastRatio(fill, inks[1]);
  return a >= b ? { ink: inks[0], ratio: a } : { ink: inks[1], ratio: b };
}

/**
 * A fill a label sits on: visible against the page, and carrying an ink that
 * reads at 4.5:1. Walked away from the page, so a near-white brand on a light
 * page is deepened and a navy brand on a dark page is lifted.
 */
function deriveFill(color: string, surfaces: string[], inks: [string, string]): { fill: string; ink: string } {
  const fill = nearest(
    color,
    directionAwayFrom(surfaces),
    (c) => surfaces.every((s) => contrastRatio(c, s) >= FILL_SEPARATION) && bestInk(c, inks).ratio >= TEXT_CONTRAST,
  );
  return { fill, ink: bestInk(fill, inks).ink };
}

/**
 * A quiet wash of `stroke` over `surface` — selected rows, chips, soft
 * badges. Starts at `percent` and backs off until every guard ink (body and
 * secondary text) still reads on it, the way `deriveCanvas` bounds the page.
 */
function deriveSoft(surface: string, stroke: string, percent: number, guards: string[]): string {
  for (let pct = percent; pct >= 4; pct--) {
    const candidate = mix(surface, stroke, pct / 100);
    if (guards.every((g) => contrastRatio(g, candidate) >= TEXT_CONTRAST)) return candidate;
  }
  return mix(surface, stroke, 0.04);
}

/** A fill that must stand apart from a bar (3:1) AND carry a readable ink. */
function deriveIndicator(color: string, bar: string, inks: [string, string]): { fill: string; ink: string } {
  const dir: -1 | 1 = isDarkColor(bar) ? 1 : -1;
  const fill = nearest(color, dir, (c) => contrastRatio(c, bar) >= UI_CONTRAST && bestInk(c, inks).ratio >= TEXT_CONTRAST);
  return { fill, ink: bestInk(fill, inks).ink };
}

/* ── Status ─────────────────────────────────────────────────────────────── */

const EARTHY_STATUS = {
  success: '#3f6212',
  successBg: '#e8f0d4',
  warning: '#8a4b0b',
  warningBg: '#f7e6c8',
  danger: '#9f1d1d',
  dangerBg: '#f6ddd6',
  info: '#1d4f8c',
  infoBg: '#dbe7f4',
} as const;

const DARK_STATUS_INKS = {
  success: '#86efac',
  warning: '#fcd34d',
  danger: '#fca5a5',
  info: '#93c5fd',
} as const;

/* ══════════════════════════════════════════════════════════════════════════
   THE COLOUR RESOLVER
   ══════════════════════════════════════════════════════════════════════════ */

function resolveColors(
  seed: SeedPalette,
  mode: Mode,
  overrides: DesignOverrides,
  surfaceTokens: Required<SurfaceTokens>,
  adjusted: string[],
): ResolvedColors {
  const dark = mode === 'dark';
  const note = (name: string, before: string, after: string) => {
    if (before.toLowerCase() !== after.toLowerCase()) adjusted.push(name);
  };

  const canvas = seed.canvas;
  const surface = seed.surface;
  const surfaceAlt = seed.surfaceAlt;
  const backdrop = (seed.backdrop ?? []).slice(0, 3);

  // Glass: the text sits on the card's COMPOSITE over whatever is behind it,
  // so every check below includes each of those composites.
  const glass = surfaceTokens.style === 'glass';
  const cardComposites = glass ? [canvas, ...backdrop].map((b) => mix(b, surface, surfaceTokens.glassOpacity)) : [];
  const card = glass ? alpha(surface, surfaceTokens.glassOpacity) : surface;
  const textSurfaces = [surface, canvas, surfaceAlt, ...cardComposites];

  // -- Neutrals ----------------------------------------------------------------
  const text = ensure(seed.text, textSurfaces, TEXT_CONTRAST);
  note('text', seed.text, text);
  const textSecondary = ensure(seed.textSecondary, textSurfaces, TEXT_CONTRAST);
  note('textSecondary', seed.textSecondary, textSecondary);
  const border = seed.border;
  const borderStrong = ensure(border, [surface, canvas], UI_CONTRAST);
  const track = mix(surface, text, dark ? 0.16 : 0.1);

  // The two inks a filled control can carry.
  const inks: [string, string] = [WHITE, dark ? canvas : text];

  // -- Primary -----------------------------------------------------------------
  const primarySeed = normalizeHex(overrides.primaryColor) ?? seed.primary;
  const { fill: primary, ink: onPrimary } = deriveFill(primarySeed, [surface, canvas], inks);
  note('primary', primarySeed, primary);
  const primaryStroke = ensure(primarySeed, [surface, canvas, track], UI_CONTRAST);
  const primarySoft = deriveSoft(surface, primaryStroke, dark ? 24 : 12, [text, textSecondary]);
  const primaryText = ensure(primarySeed, [...textSurfaces, primarySoft], TEXT_CONTRAST);

  // -- Accent ------------------------------------------------------------------
  const accentSeed = normalizeHex(overrides.accentColor) ?? seed.accent;
  const { fill: accent, ink: onAccent } = deriveFill(accentSeed, [surface, canvas], inks);
  note('accent', accentSeed, accent);
  const accentStroke = ensure(accentSeed, [surface, canvas, track], UI_CONTRAST);
  const accentSoft = deriveSoft(surface, accentStroke, dark ? 24 : 14, [text, textSecondary]);
  const accentText = ensure(accentSeed, [...textSurfaces, accentSoft], TEXT_CONTRAST);

  // Muted text is derived, so it can be held to every surface a card might
  // be: plain, quiet, glass composites, and the brand and accent tints.
  const textMuted = ensure(mix(textSecondary, surface, 0.22), [...textSurfaces, primarySoft, accentSoft], TEXT_CONTRAST);

  // -- The deep band -----------------------------------------------------------
  // An organization that brings its own primary gets its own band too; a
  // template's authored band only survives when the primary is the template's.
  const inverseSeed =
    !overrides.primaryColor && seed.inverse
      ? seed.inverse
      : dark
        ? mix(canvas, primary, 0.42)
        : shade(primary, -0.42);
  const inverseFill = deriveFill(inverseSeed, [canvas], [WHITE, dark ? canvas : text]);
  const inverse = inverseFill.fill;
  const onInverse = inverseFill.ink;
  const inverseMuted = ensure(mix(onInverse, inverse, 0.28), [inverse], TEXT_CONTRAST);
  const inverseAccentSeed = contrastRatio(accent, inverse) > contrastRatio(primaryStroke, inverse) ? accent : primaryStroke;
  const inverseAccent = ensure(inverseAccentSeed, [inverse], UI_CONTRAST);
  const band = deriveIndicator(inverseAccentSeed, inverse, [WHITE, isDarkColor(inverse) ? inverse : text]);

  // -- Gradient ----------------------------------------------------------------
  const gradientSeed: [string, string] = overrides.primaryColor
    ? [primary, seed.gradient?.[1] ?? accent]
    : seed.gradient ?? [primary, mix(primary, accent, 0.65)];
  // One ink across the whole gradient: the stops are walked together until
  // the ink reads on both ends.
  const gInk = bestInk(gradientSeed[0], [WHITE, dark ? canvas : text]).ink;
  const gDir: -1 | 1 = gInk === WHITE ? -1 : 1;
  const gradient = gradientSeed.map((stop) =>
    walk(stop, gDir, (c) => contrastRatio(c, gInk) >= TEXT_CONTRAST),
  ) as [string, string];

  // -- Status ------------------------------------------------------------------
  const statusInks = dark
    ? DARK_STATUS_INKS
    : seed.status === 'earthy'
      ? EARTHY_STATUS
      : STATUS;
  const statusSoft = (ink: string, given?: string) => (dark || !given ? mix(surface, ink, dark ? 0.2 : 0.14) : given);
  const statusPair = (ink: string, given?: string) => {
    const soft = statusSoft(ink, given);
    return { ink: ensure(ink, [soft, ...textSurfaces], TEXT_CONTRAST), soft };
  };
  const light = statusInks as Partial<Record<string, string>>;
  const success = statusPair(statusInks.success, light.successBg);
  const warning = statusPair(statusInks.warning, light.warningBg);
  const danger = statusPair(statusInks.danger, light.dangerBg);
  const info = statusPair(statusInks.info, light.infoBg);

  // -- Navigation --------------------------------------------------------------
  const nav = seed.nav ?? surface;
  const navDark = isDarkColor(nav);
  const navText = ensure(navDark ? mix(nav, WHITE, 0.72) : textSecondary, [nav], TEXT_CONTRAST);
  const indicator = deriveIndicator(primary, nav, [WHITE, navDark ? nav : text]);
  // Active text: whichever of the brand colours already separates best from
  // the bar (gold on a navy bar, not navy on navy), then ensured.
  const activeSeed = contrastRatio(primarySeed, nav) >= contrastRatio(accentSeed, nav) ? primarySeed : accentSeed;
  const navActiveText = ensure(activeSeed, [nav], TEXT_CONTRAST);
  const navSoft = mix(nav, ensure(primarySeed, [nav], UI_CONTRAST), navDark ? 0.28 : 0.14);
  const onNavSoft = ensure(navActiveText, [navSoft], TEXT_CONTRAST);

  // -- Charts & subjects -------------------------------------------------------
  const chartSeed = seed.chart?.length
    ? seed.chart.slice(0, 4)
    : [primaryStroke, accentStroke, mix(primaryStroke, text, 0.45), mix(accentStroke, text, 0.45)];
  const chart = chartSeed.map((c) => ensure(c, [surface, ...cardComposites], UI_CONTRAST));
  while (chart.length < 4) chart.push(chart[chart.length % Math.max(1, chart.length)] ?? primaryStroke);

  const subjects = SUBJECT_TONES.map((tone) => {
    if (!dark) return { bg: tone.bg, fg: ensure(tone.fg, [tone.bg], TEXT_CONTRAST) };
    const bg = mix(surface, shade(tone.fg, 0.25), 0.5);
    return { bg, fg: ensure(tone.bg, [bg], TEXT_CONTRAST) };
  });

  return {
    mode,
    canvas,
    surface,
    surfaceAlt,
    card,
    cardComposites,
    text,
    textSecondary,
    textMuted,
    border,
    borderStrong,
    track,
    primary,
    onPrimary,
    primaryText,
    primaryStroke,
    primarySoft,
    accent,
    onAccent,
    accentText,
    accentStroke,
    accentSoft,
    inverse,
    onInverse,
    inverseMuted,
    inverseAccent,
    bandIndicator: band.fill,
    onBandIndicator: band.ink,
    gradient,
    onGradient: gInk,
    backdrop,
    success: success.ink,
    successSoft: success.soft,
    warning: warning.ink,
    warningSoft: warning.soft,
    danger: danger.ink,
    dangerSoft: danger.soft,
    info: info.ink,
    infoSoft: info.soft,
    nav,
    navText,
    navIndicator: indicator.fill,
    onNavIndicator: indicator.ink,
    navActiveText,
    navSoft,
    onNavSoft,
    chart,
    subjects,
    shadow: dark ? '#000000' : mix(text, primary, 0.25),
    statusBar: luminance(canvas) > 0.3 ? 'dark' : 'light',
  };
}

/* ══════════════════════════════════════════════════════════════════════════
   TYPE, SPACE, SHAPE
   ══════════════════════════════════════════════════════════════════════════ */

/** Nunito's tall metrics clip below this on Android. */
const ROUNDED_MIN_LEADING = 1.25;

function resolveType(template: DesignTemplate): Record<TypeRole, TypeSpec> {
  const t = template.typography;
  const lh = (size: number, ratio: number, face: FontKey) =>
    Math.round(size * Math.max(ratio, face === 'rounded' ? ROUNDED_MIN_LEADING : 1.05));
  const spec = (
    face: FontKey,
    weight: Weight,
    size: number,
    ratio: number,
    extra: Partial<Pick<TypeSpec, 'tracking' | 'upper' | 'italic' | 'tabular'>> = {},
  ): TypeSpec => ({
    face,
    weight,
    size,
    lineHeight: lh(size, ratio, face),
    tracking: extra.tracking ?? 0,
    upper: extra.upper ?? false,
    italic: extra.italic ?? false,
    tabular: extra.tabular ?? false,
  });
  const upperLabels = t.labelCase === 'upper';
  const button = template.components.button;

  return {
    display: spec(t.faces.display, t.weights.display, t.sizes.display, t.displayLeading, {
      tracking: t.tracking.display,
      italic: t.displayItalic,
    }),
    title: spec(t.faces.display, t.weights.display, t.sizes.title, Math.max(t.displayLeading, 1.15), {
      tracking: t.tracking.display * 0.7,
      italic: t.displayItalic,
    }),
    heading: spec(t.faces.display, t.weights.heading, t.sizes.heading, 1.3),
    subheading: spec(t.faces.text, t.weights.strong, t.sizes.subheading, 1.35),
    body: spec(t.faces.text, t.weights.text, t.sizes.body, t.leading),
    bodyStrong: spec(t.faces.text, t.weights.strong, t.sizes.body, t.leading),
    small: spec(t.faces.text, t.weights.text, t.sizes.small, 1.4),
    label: spec(t.faces.label, t.weights.label, t.sizes.small, 1.35, {
      tracking: upperLabels ? Math.min(t.tracking.label, 1.2) : 0,
      upper: upperLabels,
    }),
    overline: spec(t.faces.label, t.weights.label, Math.max(11, t.sizes.caption - 1), 1.35, {
      tracking: Math.max(0.6, t.tracking.label),
      upper: true,
    }),
    caption: spec(t.faces.text, t.weights.text, t.sizes.caption, 1.35),
    stat: spec(t.faces.numeric, t.weights.display, t.sizes.stat, 1.1, {
      tracking: Math.min(0, t.tracking.display),
      tabular: true,
    }),
    button: spec(t.faces.label, t.weights.strong, Math.min(16, t.sizes.body), 1.3, {
      tracking: button.case === 'upper' ? 0.9 : 0,
      upper: button.case === 'upper',
    }),
    nav: spec(t.faces.label, t.weights.label, 11, 1.3, {
      tracking: upperLabels ? 0.6 : 0,
      upper: upperLabels,
    }),
    // The player reads for long stretches, so it has a floor no template can
    // go under, and a relaxed line height whatever the template's rhythm.
    question: spec(t.faces.text, t.weights.strong, Math.max(17, t.sizes.body + 3), Math.max(1.5, t.leading)),
    option: spec(t.faces.text, t.weights.text, Math.max(16, t.sizes.body + 1), Math.max(1.45, t.leading)),
    timer: spec(t.faces.numeric, '700', 17, 1.3, { tabular: true }),
  };
}

const DENSITY_FACTOR = { compact: 0.84, regular: 1, airy: 1.16 } as const;

function resolveSpace(template: DesignTemplate, overrides: DesignOverrides): ResolvedDesign['space'] {
  const s = template.spacing;
  const scale = overrides.density ? DENSITY_FACTOR[overrides.density] / DENSITY_FACTOR[s.density] : 1;
  const r = (n: number, floor: number) => Math.max(floor, Math.round(n * scale));
  const gap = r(s.gap, 6);
  return {
    gutter: r(s.gutter, 12),
    gap,
    cardPad: r(s.cardPad, 10),
    section: r(s.section, 12),
    xs: Math.max(2, Math.round(gap / 3)),
    sm: Math.max(4, Math.round(gap / 2)),
    md: gap,
    lg: Math.round(gap * 1.5),
  };
}

export function corners(value: Corner): Corners {
  if (Array.isArray(value)) return { tl: value[0], tr: value[1], br: value[2], bl: value[3] };
  return { tl: value, tr: value, br: value, bl: value };
}

/* ══════════════════════════════════════════════════════════════════════════
   THE ENTRY POINT
   ══════════════════════════════════════════════════════════════════════════ */

/** The modes a template can be shown in. */
export function supportedModes(template: DesignTemplate): Mode[] {
  switch (template.appearance.strategy) {
    case 'light-only':
      return ['light'];
    case 'dark-only':
      return ['dark'];
    default:
      return ['light', 'dark'];
  }
}

/**
 * Which mode to paint: the organization's preference where the template
 * supports it, the device's when the preference is "system", and the
 * template's own default otherwise. A light-only template asked for dark stays
 * light — that is its stated strategy, not a failure.
 */
export function pickMode(
  template: DesignTemplate,
  preference: AppearancePreference | undefined,
  system: Mode | null | undefined,
): Mode {
  const modes = supportedModes(template);
  if (modes.length === 1) return modes[0];
  const wanted = preference === 'light' || preference === 'dark' ? preference : (system ?? template.appearance.default);
  return modes.includes(wanted) ? wanted : template.appearance.default;
}

/**
 * Resolve a template. `overrides` must already be normalized
 * (`normalizeOverrides`); `mode` may be forced by a preview's light/dark
 * switch, and otherwise comes from `pickMode`.
 */
export function resolveDesign(
  template: DesignTemplate,
  overrides: DesignOverrides = {},
  options: { mode?: Mode; system?: Mode | null } = {},
): ResolvedDesign {
  const modes = supportedModes(template);
  const mode =
    options.mode && modes.includes(options.mode) ? options.mode : pickMode(template, overrides.appearance, options.system);
  const seed = (mode === 'dark' ? template.colors.dark : template.colors.light) ?? template.colors.light ?? template.colors.dark;
  if (!seed) throw new Error(`Template ${template.meta.id} has no palette.`);

  const surface: Required<SurfaceTokens> = {
    style: template.surface.style,
    borderWidth: template.surface.borderWidth,
    elevation: template.surface.elevation,
    glassOpacity: template.surface.glassOpacity ?? 0.8,
    offset: template.surface.offset ?? 4,
  };

  const adjusted: string[] = [];
  const color = resolveColors(seed, mode, overrides, surface, adjusted);

  return {
    id: template.meta.id,
    version: template.meta.version,
    meta: template.meta,
    mode,
    modes,
    color,
    type: resolveType(template),
    space: resolveSpace(template, overrides),
    shape: {
      card: corners(template.shape.card),
      hero: corners(template.shape.hero),
      control: template.shape.control,
      chip: template.shape.chip,
      icon: corners(template.shape.icon),
      sheet: template.shape.sheet,
    },
    surface,
    components: template.components,
    layout: template.layout,
    screens: template.screens,
    overrides,
    adjusted,
  };
}
