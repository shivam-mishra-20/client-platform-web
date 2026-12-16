"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.TYPE_ROLES = exports.FILL_SEPARATION = exports.UI_CONTRAST = exports.TEXT_CONTRAST = void 0;
exports.bestInk = bestInk;
exports.corners = corners;
exports.supportedModes = supportedModes;
exports.pickMode = pickMode;
exports.resolveDesign = resolveDesign;
const color_1 = require("../color");
const tones_1 = require("./tones");
/** WCAG AA body text. */
exports.TEXT_CONTRAST = 4.5;
/** WCAG 1.4.11 — boundaries, focus rings, progress fills, chart marks. */
exports.UI_CONTRAST = 3;
/** A filled control must at least be visible against the page. */
exports.FILL_SEPARATION = 1.4;
exports.TYPE_ROLES = [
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
];
/* ══════════════════════════════════════════════════════════════════════════
   COLOUR ARITHMETIC
   ══════════════════════════════════════════════════════════════════════════ */
const WHITE = '#ffffff';
function isDarkColor(hex) {
    return (0, color_1.luminance)(hex) < 0.18;
}
/**
 * Walk a colour toward black (-1) or white (+1) in 4% steps until `ok` holds.
 * The first passing colour wins, so a colour that already passes is returned
 * exactly as it came in.
 */
function walk(color, direction, ok) {
    for (let step = 0; step <= 25; step++) {
        const candidate = step === 0 ? color : (0, color_1.shade)(color, direction * step * 0.04);
        if (ok(candidate))
            return candidate;
    }
    return direction < 0 ? '#000000' : WHITE;
}
/** Text and strokes prefer to move AWAY from the surfaces they sit on. */
function directionAwayFrom(surfaces) {
    const mean = surfaces.reduce((sum, s) => sum + (0, color_1.luminance)(s), 0) / surfaces.length;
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
function nearest(color, preferred, ok) {
    if (ok(color))
        return color;
    for (let step = 1; step <= 25; step++) {
        const first = (0, color_1.shade)(color, preferred * step * 0.04);
        if (ok(first))
            return first;
        const second = (0, color_1.shade)(color, -preferred * step * 0.04);
        if (ok(second))
            return second;
    }
    return walk(color, preferred, ok);
}
/** `color`, moved only as far as it must to reach `min`:1 on every surface. */
function ensure(color, surfaces, min) {
    return nearest(color, directionAwayFrom(surfaces), (c) => surfaces.every((s) => (0, color_1.contrastRatio)(c, s) >= min));
}
/** The better of two inks on a fill, and how well it reads. */
function bestInk(fill, inks) {
    const a = (0, color_1.contrastRatio)(fill, inks[0]);
    const b = (0, color_1.contrastRatio)(fill, inks[1]);
    return a >= b ? { ink: inks[0], ratio: a } : { ink: inks[1], ratio: b };
}
/**
 * A fill a label sits on: visible against the page, and carrying an ink that
 * reads at 4.5:1. Walked away from the page, so a near-white brand on a light
 * page is deepened and a navy brand on a dark page is lifted.
 */
function deriveFill(color, surfaces, inks) {
    const fill = nearest(color, directionAwayFrom(surfaces), (c) => surfaces.every((s) => (0, color_1.contrastRatio)(c, s) >= exports.FILL_SEPARATION) && bestInk(c, inks).ratio >= exports.TEXT_CONTRAST);
    return { fill, ink: bestInk(fill, inks).ink };
}
/**
 * A quiet wash of `stroke` over `surface` — selected rows, chips, soft
 * badges. Starts at `percent` and backs off until every guard ink (body and
 * secondary text) still reads on it, the way `deriveCanvas` bounds the page.
 */
function deriveSoft(surface, stroke, percent, guards) {
    for (let pct = percent; pct >= 4; pct--) {
        const candidate = (0, color_1.mix)(surface, stroke, pct / 100);
        if (guards.every((g) => (0, color_1.contrastRatio)(g, candidate) >= exports.TEXT_CONTRAST))
            return candidate;
    }
    return (0, color_1.mix)(surface, stroke, 0.04);
}
/** A fill that must stand apart from a bar (3:1) AND carry a readable ink. */
function deriveIndicator(color, bar, inks) {
    const dir = isDarkColor(bar) ? 1 : -1;
    const fill = nearest(color, dir, (c) => (0, color_1.contrastRatio)(c, bar) >= exports.UI_CONTRAST && bestInk(c, inks).ratio >= exports.TEXT_CONTRAST);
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
};
const DARK_STATUS_INKS = {
    success: '#86efac',
    warning: '#fcd34d',
    danger: '#fca5a5',
    info: '#93c5fd',
};
/* ══════════════════════════════════════════════════════════════════════════
   THE COLOUR RESOLVER
   ══════════════════════════════════════════════════════════════════════════ */
function resolveColors(seed, mode, overrides, surfaceTokens, adjusted) {
    const dark = mode === 'dark';
    const note = (name, before, after) => {
        if (before.toLowerCase() !== after.toLowerCase())
            adjusted.push(name);
    };
    const canvas = seed.canvas;
    const surface = seed.surface;
    const surfaceAlt = seed.surfaceAlt;
    const backdrop = (seed.backdrop ?? []).slice(0, 3);
    // Glass: the text sits on the card's COMPOSITE over whatever is behind it,
    // so every check below includes each of those composites.
    const glass = surfaceTokens.style === 'glass';
    const cardComposites = glass ? [canvas, ...backdrop].map((b) => (0, color_1.mix)(b, surface, surfaceTokens.glassOpacity)) : [];
    const card = glass ? (0, color_1.alpha)(surface, surfaceTokens.glassOpacity) : surface;
    const textSurfaces = [surface, canvas, surfaceAlt, ...cardComposites];
    // -- Neutrals ----------------------------------------------------------------
    const text = ensure(seed.text, textSurfaces, exports.TEXT_CONTRAST);
    note('text', seed.text, text);
    const textSecondary = ensure(seed.textSecondary, textSurfaces, exports.TEXT_CONTRAST);
    note('textSecondary', seed.textSecondary, textSecondary);
    const border = seed.border;
    const borderStrong = ensure(border, [surface, canvas], exports.UI_CONTRAST);
    const track = (0, color_1.mix)(surface, text, dark ? 0.16 : 0.1);
    // The two inks a filled control can carry.
    const inks = [WHITE, dark ? canvas : text];
    // -- Primary -----------------------------------------------------------------
    const primarySeed = (0, color_1.normalizeHex)(overrides.primaryColor) ?? seed.primary;
    const { fill: primary, ink: onPrimary } = deriveFill(primarySeed, [surface, canvas], inks);
    note('primary', primarySeed, primary);
    const primaryStroke = ensure(primarySeed, [surface, canvas, track], exports.UI_CONTRAST);
    const primarySoft = deriveSoft(surface, primaryStroke, dark ? 24 : 12, [text, textSecondary]);
    const primaryText = ensure(primarySeed, [...textSurfaces, primarySoft], exports.TEXT_CONTRAST);
    // -- Accent ------------------------------------------------------------------
    const accentSeed = (0, color_1.normalizeHex)(overrides.accentColor) ?? seed.accent;
    const { fill: accent, ink: onAccent } = deriveFill(accentSeed, [surface, canvas], inks);
    note('accent', accentSeed, accent);
    const accentStroke = ensure(accentSeed, [surface, canvas, track], exports.UI_CONTRAST);
    const accentSoft = deriveSoft(surface, accentStroke, dark ? 24 : 14, [text, textSecondary]);
    const accentText = ensure(accentSeed, [...textSurfaces, accentSoft], exports.TEXT_CONTRAST);
    // Muted text is derived, so it can be held to every surface a card might
    // be: plain, quiet, glass composites, and the brand and accent tints.
    const textMuted = ensure((0, color_1.mix)(textSecondary, surface, 0.22), [...textSurfaces, primarySoft, accentSoft], exports.TEXT_CONTRAST);
    // -- The deep band -----------------------------------------------------------
    // An organization that brings its own primary gets its own band too; a
    // template's authored band only survives when the primary is the template's.
    const inverseSeed = !overrides.primaryColor && seed.inverse
        ? seed.inverse
        : dark
            ? (0, color_1.mix)(canvas, primary, 0.42)
            : (0, color_1.shade)(primary, -0.42);
    const inverseFill = deriveFill(inverseSeed, [canvas], [WHITE, dark ? canvas : text]);
    const inverse = inverseFill.fill;
    const onInverse = inverseFill.ink;
    const inverseMuted = ensure((0, color_1.mix)(onInverse, inverse, 0.28), [inverse], exports.TEXT_CONTRAST);
    const inverseAccentSeed = (0, color_1.contrastRatio)(accent, inverse) > (0, color_1.contrastRatio)(primaryStroke, inverse) ? accent : primaryStroke;
    const inverseAccent = ensure(inverseAccentSeed, [inverse], exports.UI_CONTRAST);
    const band = deriveIndicator(inverseAccentSeed, inverse, [WHITE, isDarkColor(inverse) ? inverse : text]);
    // -- Gradient ----------------------------------------------------------------
    const gradientSeed = overrides.primaryColor
        ? [primary, seed.gradient?.[1] ?? accent]
        : seed.gradient ?? [primary, (0, color_1.mix)(primary, accent, 0.65)];
    // One ink across the whole gradient: the stops are walked together until
    // the ink reads on both ends.
    const gInk = bestInk(gradientSeed[0], [WHITE, dark ? canvas : text]).ink;
    const gDir = gInk === WHITE ? -1 : 1;
    const gradient = gradientSeed.map((stop) => walk(stop, gDir, (c) => (0, color_1.contrastRatio)(c, gInk) >= exports.TEXT_CONTRAST));
    // -- Status ------------------------------------------------------------------
    const statusInks = dark
        ? DARK_STATUS_INKS
        : seed.status === 'earthy'
            ? EARTHY_STATUS
            : tones_1.DESIGN_STATUS;
    const statusSoft = (ink, given) => (dark || !given ? (0, color_1.mix)(surface, ink, dark ? 0.2 : 0.14) : given);
    const statusPair = (ink, given) => {
        const soft = statusSoft(ink, given);
        return { ink: ensure(ink, [soft, ...textSurfaces], exports.TEXT_CONTRAST), soft };
    };
    const light = statusInks;
    const success = statusPair(statusInks.success, light.successBg);
    const warning = statusPair(statusInks.warning, light.warningBg);
    const danger = statusPair(statusInks.danger, light.dangerBg);
    const info = statusPair(statusInks.info, light.infoBg);
    // -- Navigation --------------------------------------------------------------
    const nav = seed.nav ?? surface;
    const navDark = isDarkColor(nav);
    const navText = ensure(navDark ? (0, color_1.mix)(nav, WHITE, 0.72) : textSecondary, [nav], exports.TEXT_CONTRAST);
    const indicator = deriveIndicator(primary, nav, [WHITE, navDark ? nav : text]);
    // Active text: whichever of the brand colours already separates best from
    // the bar (gold on a navy bar, not navy on navy), then ensured.
    const activeSeed = (0, color_1.contrastRatio)(primarySeed, nav) >= (0, color_1.contrastRatio)(accentSeed, nav) ? primarySeed : accentSeed;
    const navActiveText = ensure(activeSeed, [nav], exports.TEXT_CONTRAST);
    const navSoft = (0, color_1.mix)(nav, ensure(primarySeed, [nav], exports.UI_CONTRAST), navDark ? 0.28 : 0.14);
    const onNavSoft = ensure(navActiveText, [navSoft], exports.TEXT_CONTRAST);
    // -- Charts & subjects -------------------------------------------------------
    const chartSeed = seed.chart?.length
        ? seed.chart.slice(0, 4)
        : [primaryStroke, accentStroke, (0, color_1.mix)(primaryStroke, text, 0.45), (0, color_1.mix)(accentStroke, text, 0.45)];
    const chart = chartSeed.map((c) => ensure(c, [surface, ...cardComposites], exports.UI_CONTRAST));
    while (chart.length < 4)
        chart.push(chart[chart.length % Math.max(1, chart.length)] ?? primaryStroke);
    const subjects = tones_1.SUBJECT_TONES.map((tone) => {
        if (!dark)
            return { bg: tone.bg, fg: ensure(tone.fg, [tone.bg], exports.TEXT_CONTRAST) };
        const bg = (0, color_1.mix)(surface, (0, color_1.shade)(tone.fg, 0.25), 0.5);
        return { bg, fg: ensure(tone.bg, [bg], exports.TEXT_CONTRAST) };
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
        shadow: dark ? '#000000' : (0, color_1.mix)(text, primary, 0.25),
        statusBar: (0, color_1.luminance)(canvas) > 0.3 ? 'dark' : 'light',
    };
}
/* ══════════════════════════════════════════════════════════════════════════
   TYPE, SPACE, SHAPE
   ══════════════════════════════════════════════════════════════════════════ */
/** Nunito's tall metrics clip below this on Android. */
const ROUNDED_MIN_LEADING = 1.25;
function resolveType(template) {
    const t = template.typography;
    const lh = (size, ratio, face) => Math.round(size * Math.max(ratio, face === 'rounded' ? ROUNDED_MIN_LEADING : 1.05));
    const spec = (face, weight, size, ratio, extra = {}) => ({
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
const DENSITY_FACTOR = { compact: 0.84, regular: 1, airy: 1.16 };
function resolveSpace(template, overrides) {
    const s = template.spacing;
    const scale = overrides.density ? DENSITY_FACTOR[overrides.density] / DENSITY_FACTOR[s.density] : 1;
    const r = (n, floor) => Math.max(floor, Math.round(n * scale));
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
function corners(value) {
    if (Array.isArray(value))
        return { tl: value[0], tr: value[1], br: value[2], bl: value[3] };
    return { tl: value, tr: value, br: value, bl: value };
}
/* ══════════════════════════════════════════════════════════════════════════
   THE ENTRY POINT
   ══════════════════════════════════════════════════════════════════════════ */
/** The modes a template can be shown in. */
function supportedModes(template) {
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
function pickMode(template, preference, system) {
    const modes = supportedModes(template);
    if (modes.length === 1)
        return modes[0];
    const wanted = preference === 'light' || preference === 'dark' ? preference : (system ?? template.appearance.default);
    return modes.includes(wanted) ? wanted : template.appearance.default;
}
/**
 * Resolve a template. `overrides` must already be normalized
 * (`normalizeOverrides`); `mode` may be forced by a preview's light/dark
 * switch, and otherwise comes from `pickMode`.
 */
function resolveDesign(template, overrides = {}, options = {}) {
    const modes = supportedModes(template);
    const mode = options.mode && modes.includes(options.mode) ? options.mode : pickMode(template, overrides.appearance, options.system);
    const seed = (mode === 'dark' ? template.colors.dark : template.colors.light) ?? template.colors.light ?? template.colors.dark;
    if (!seed)
        throw new Error(`Template ${template.meta.id} has no palette.`);
    const surface = {
        style: template.surface.style,
        borderWidth: template.surface.borderWidth,
        elevation: template.surface.elevation,
        glassOpacity: template.surface.glassOpacity ?? 0.8,
        offset: template.surface.offset ?? 4,
    };
    const adjusted = [];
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
//# sourceMappingURL=resolve.js.map