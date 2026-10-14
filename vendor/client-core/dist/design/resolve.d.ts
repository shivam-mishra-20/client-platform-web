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
import { type SubjectTone } from './tones';
import type { AppearancePreference, ComponentVariants, Corner, DesignOverrides, DesignTemplate, FontKey, LayoutVariants, ScreenConfigs, SurfaceTokens, TemplateMeta, Weight } from './schema';
export type Mode = 'light' | 'dark';
/** WCAG AA body text. */
export declare const TEXT_CONTRAST = 4.5;
/** WCAG 1.4.11 — boundaries, focus rings, progress fills, chart marks. */
export declare const UI_CONTRAST = 3;
/** A filled control must at least be visible against the page. */
export declare const FILL_SEPARATION = 1.4;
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
export declare const TYPE_ROLES: readonly ["display", "title", "heading", "subheading", "body", "bodyStrong", "small", "label", "overline", "caption", "stat", "button", "nav", "question", "option", "timer"];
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
    shape: {
        card: Corners;
        hero: Corners;
        control: number;
        chip: number;
        icon: Corners;
        sheet: number;
    };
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
/** The better of two inks on a fill, and how well it reads. */
export declare function bestInk(fill: string, inks: [string, string]): {
    ink: string;
    ratio: number;
};
export declare function corners(value: Corner): Corners;
/** The modes a template can be shown in. */
export declare function supportedModes(template: DesignTemplate): Mode[];
/**
 * Which mode to paint: the organization's preference where the template
 * supports it, the device's when the preference is "system", and the
 * template's own default otherwise. A light-only template asked for dark stays
 * light — that is its stated strategy, not a failure.
 */
export declare function pickMode(template: DesignTemplate, preference: AppearancePreference | undefined, system: Mode | null | undefined): Mode;
/**
 * Resolve a template. `overrides` must already be normalized
 * (`normalizeOverrides`); `mode` may be forced by a preview's light/dark
 * switch, and otherwise comes from `pickMode`.
 */
export declare function resolveDesign(template: DesignTemplate, overrides?: DesignOverrides, options?: {
    mode?: Mode;
    system?: Mode | null;
}): ResolvedDesign;
//# sourceMappingURL=resolve.d.ts.map