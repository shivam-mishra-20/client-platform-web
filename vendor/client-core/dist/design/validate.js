"use strict";
/**
 * Validation for templates, overrides and stored selections.
 *
 * ── Three different trust levels ────────────────────────────────────────────
 *   a template     product code, checked by `npm run verify:design` — a
 *                  problem here is a bug to fix before shipping, so
 *                  `validateTemplate` lists every problem rather than
 *                  repairing any
 *   overrides      typed by an organization's administrator — invalid values
 *                  are DROPPED, never guessed at (`normalizeOverrides`)
 *   a selection    read back from storage or the network, written by anyone —
 *                  reduced to exactly the declared keys, or rejected
 *                  (`normalizeDesignSelection`)
 *
 * The last two are what the server will run when a selection is submitted;
 * they are written so they can be mirrored there unchanged, the way
 * `resolveBrandConfig` is mirrored between central-be and client-core.
 *
 * ── Pure ────────────────────────────────────────────────────────────────────
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.isPlainData = isPlainData;
exports.validateTemplate = validateTemplate;
exports.normalizeOverrides = normalizeOverrides;
exports.normalizeDesignSelection = normalizeDesignSelection;
exports.selectionFor = selectionFor;
const color_1 = require("../color");
const schema_1 = require("./schema");
/* ══ Mirrored body ═══════════════════════════════════════════════════════════
 * Everything from this line down is copied byte for byte into central-be
 * (src/core/platform/design/). Edit it here, then copy it across;
 * `npm run safety:design-rules` in central-be fails on any difference.
 * ══════════════════════════════════════════════════════════════════════════ */
const HEX6 = /^#[0-9a-fA-F]{6}$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SEMVER = /^\d+\.\d+\.\d+$/;
/* ══════════════════════════════════════════════════════════════════════════
   PLAIN DATA
   ══════════════════════════════════════════════════════════════════════════ */
/**
 * True when a value is JSON all the way down: no function, no class instance,
 * no symbol, no non-finite number. A template is stored and transmitted, so
 * anything JSON cannot carry is either a bug or something smuggled in.
 */
function isPlainData(value, depth = 0) {
    if (depth > 12)
        return false;
    if (value === null)
        return true;
    switch (typeof value) {
        case 'string':
        case 'boolean':
            return true;
        case 'number':
            return Number.isFinite(value);
        case 'object': {
            if (Array.isArray(value))
                return value.every((v) => isPlainData(v, depth + 1));
            const proto = Object.getPrototypeOf(value);
            if (proto !== Object.prototype && proto !== null)
                return false;
            return Object.values(value).every((v) => isPlainData(v, depth + 1));
        }
        default:
            return false;
    }
}
/* ══════════════════════════════════════════════════════════════════════════
   TEMPLATES
   ══════════════════════════════════════════════════════════════════════════ */
function oneOf(list, value) {
    return typeof value === 'string' && list.includes(value);
}
function inRange(value, min, max) {
    return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}
function cornerOk(value) {
    if (typeof value === 'number')
        return inRange(value, 0, 999);
    return Array.isArray(value) && value.length === 4 && value.every((v) => inRange(v, 0, 999));
}
const PALETTE_REQUIRED = [
    'canvas',
    'surface',
    'surfaceAlt',
    'text',
    'textSecondary',
    'border',
    'primary',
    'accent',
];
function paletteProblems(name, p) {
    if (!p)
        return [];
    const out = [];
    for (const key of PALETTE_REQUIRED) {
        if (!HEX6.test(String(p[key] ?? '')))
            out.push(`${name}.${key} must be #rrggbb`);
    }
    for (const key of ['inverse', 'nav']) {
        if (p[key] !== undefined && !HEX6.test(String(p[key])))
            out.push(`${name}.${key} must be #rrggbb`);
    }
    if (p.gradient !== undefined && !(Array.isArray(p.gradient) && p.gradient.length === 2 && p.gradient.every((c) => HEX6.test(c)))) {
        out.push(`${name}.gradient must be two #rrggbb stops`);
    }
    for (const [key, max] of [['backdrop', 3], ['chart', 4]]) {
        const list = p[key];
        if (list !== undefined && !(Array.isArray(list) && list.length <= max && list.every((c) => HEX6.test(c)))) {
            out.push(`${name}.${key} must be at most ${max} #rrggbb colours`);
        }
    }
    if (p.status !== undefined && !oneOf(schema_1.STATUS_STYLES, p.status))
        out.push(`${name}.status is not a status style`);
    return out;
}
/**
 * Every problem with a template, as sentences. Empty means valid.
 *
 * Bounds are design bounds, not type bounds: a body size of 11 is a number,
 * and it is also a template that fails a student reading on a bus.
 */
function validateTemplate(t) {
    const out = [];
    const need = (ok, problem) => {
        if (!ok)
            out.push(problem);
    };
    need(isPlainData(t), 'template must be plain JSON data (no functions or instances)');
    need(t.schemaVersion === schema_1.DESIGN_SCHEMA_VERSION, `schemaVersion must be ${schema_1.DESIGN_SCHEMA_VERSION}`);
    // -- Identity ---------------------------------------------------------------
    const m = t.meta;
    need(SLUG.test(m.id) && m.id.length <= 40, 'meta.id must be a short kebab-case slug');
    need(typeof m.name === 'string' && m.name.length >= 3 && m.name.length <= 32, 'meta.name must be 3–32 characters');
    need(oneOf(schema_1.CATEGORY_IDS, m.category), 'meta.category is not a category');
    need(typeof m.description === 'string' && m.description.length >= 20 && m.description.length <= 140, 'meta.description must be 20–140 characters');
    need(Array.isArray(m.keywords) && m.keywords.length >= 2 && m.keywords.length <= 6, 'meta.keywords must list 2–6 words');
    need(SEMVER.test(m.version), 'meta.version must be semver');
    need(m.compatibility?.schema === schema_1.DESIGN_SCHEMA_VERSION, 'meta.compatibility.schema must match the schema');
    need(SEMVER.test(m.compatibility?.minAppVersion ?? ''), 'meta.compatibility.minAppVersion must be semver');
    // -- Appearance -------------------------------------------------------------
    const a = t.appearance;
    need(oneOf(schema_1.APPEARANCE_STRATEGIES, a.strategy), 'appearance.strategy is not a strategy');
    need(a.default === 'light' || a.default === 'dark', 'appearance.default must be light or dark');
    need(typeof a.note === 'string' && a.note.length >= 10, 'appearance.note must explain the strategy');
    if (a.strategy === 'light-only')
        need(Boolean(t.colors.light) && a.default === 'light', 'a light-only template needs a light palette and a light default');
    if (a.strategy === 'dark-only')
        need(Boolean(t.colors.dark) && a.default === 'dark', 'a dark-only template needs a dark palette and a dark default');
    if (a.strategy === 'adaptive')
        need(Boolean(t.colors.light && t.colors.dark), 'an adaptive template needs both palettes');
    out.push(...paletteProblems('colors.light', t.colors.light), ...paletteProblems('colors.dark', t.colors.dark));
    // -- Type -------------------------------------------------------------------
    const ty = t.typography;
    for (const [role, face] of Object.entries(ty.faces))
        need(oneOf(schema_1.FONT_KEYS, face), `typography.faces.${role} is not a font key`);
    for (const [role, weight] of Object.entries(ty.weights))
        need(oneOf(schema_1.WEIGHTS, weight), `typography.weights.${role} is not a weight`);
    const sizeBounds = {
        display: [22, 48],
        title: [20, 36],
        heading: [14, 24],
        subheading: [13, 19],
        body: [14, 18],
        small: [12, 15],
        caption: [11, 13],
        stat: [22, 56],
    };
    for (const [role, [min, max]] of Object.entries(sizeBounds)) {
        need(inRange(ty.sizes[role], min, max), `typography.sizes.${role} must be ${min}–${max}`);
    }
    need(ty.sizes.display >= ty.sizes.title && ty.sizes.title > ty.sizes.heading && ty.sizes.heading >= ty.sizes.body, 'type sizes must descend display ≥ title > heading ≥ body');
    need(inRange(ty.leading, 1.3, 1.7), 'typography.leading must be 1.3–1.7');
    need(inRange(ty.displayLeading, 1.0, 1.4), 'typography.displayLeading must be 1.0–1.4');
    need(inRange(ty.tracking.display, -1.5, 1), 'typography.tracking.display must be -1.5–1');
    need(inRange(ty.tracking.label, 0, 2), 'typography.tracking.label must be 0–2');
    need(ty.labelCase === 'upper' || ty.labelCase === 'none', 'typography.labelCase must be upper or none');
    need(typeof ty.displayItalic === 'boolean', 'typography.displayItalic must be a boolean');
    // -- Space, shape, surface --------------------------------------------------
    const s = t.spacing;
    need(oneOf(schema_1.DENSITIES, s.density), 'spacing.density is not a density');
    need(inRange(s.gutter, 14, 28), 'spacing.gutter must be 14–28');
    need(inRange(s.gap, 6, 20), 'spacing.gap must be 6–20');
    need(inRange(s.cardPad, 10, 24), 'spacing.cardPad must be 10–24');
    need(inRange(s.section, 14, 40), 'spacing.section must be 14–40');
    for (const key of ['card', 'hero', 'icon'])
        need(cornerOk(t.shape[key]), `shape.${key} must be a radius or four radii`);
    for (const key of ['control', 'chip', 'sheet'])
        need(inRange(t.shape[key], 0, 999), `shape.${key} must be 0–999`);
    const su = t.surface;
    need(oneOf(schema_1.SURFACE_STYLES, su.style), 'surface.style is not a surface style');
    need(inRange(su.borderWidth, 0, 3), 'surface.borderWidth must be 0–3');
    need(inRange(su.elevation, 0, 3), 'surface.elevation must be 0–3');
    if (su.style === 'glass')
        need(inRange(su.glassOpacity, 0.55, 0.92), 'a glass surface needs glassOpacity 0.55–0.92');
    if (su.style === 'offset')
        need(inRange(su.offset, 2, 8), 'an offset surface needs offset 2–8');
    // -- Components -------------------------------------------------------------
    const c = t.components;
    need(oneOf(schema_1.BUTTON_SHAPES, c.button.shape), 'components.button.shape');
    need(oneOf(schema_1.BUTTON_FILLS, c.button.fill), 'components.button.fill');
    need(c.button.case === 'upper' || c.button.case === 'none', 'components.button.case');
    need(oneOf(schema_1.PRESS_STYLES, c.button.pressed), 'components.button.pressed');
    need(oneOf(schema_1.BADGE_STYLES, c.badge), 'components.badge');
    need(oneOf(schema_1.ICON_SETS, c.icon.set), 'components.icon.set');
    need(oneOf(schema_1.ICON_CONTAINERS, c.icon.container), 'components.icon.container');
    need(oneOf(schema_1.ICON_TONES, c.icon.tone), 'components.icon.tone');
    need(oneOf(schema_1.PROGRESS_STYLES, c.progress), 'components.progress');
    need(oneOf(schema_1.CHART_STYLES, c.chart), 'components.chart');
    need(oneOf(schema_1.LIST_STYLES, c.list), 'components.list');
    need(oneOf(schema_1.SECTION_TITLE_STYLES, c.sectionTitle), 'components.sectionTitle');
    need(oneOf(schema_1.DIVIDER_STYLES, c.divider), 'components.divider');
    need(oneOf(schema_1.AVATAR_STYLES, c.avatar), 'components.avatar');
    need(oneOf(schema_1.EMPTY_STYLES, c.states.empty), 'components.states.empty');
    need(oneOf(schema_1.LOADING_STYLES, c.states.loading), 'components.states.loading');
    need(oneOf(schema_1.NOTICE_STYLES, c.states.notice), 'components.states.notice');
    if (c.button.fill === 'gradient')
        need(Boolean(t.colors.light?.gradient ?? t.colors.dark?.gradient), 'a gradient button needs a gradient in the palette');
    if (su.style === 'glass')
        need(Boolean((t.colors.light?.backdrop ?? t.colors.dark?.backdrop)?.length), 'a glass surface needs a backdrop to be glass over');
    // -- Chrome & screens -------------------------------------------------------
    need(oneOf(schema_1.HEADER_STYLES, t.layout.header), 'layout.header');
    need(oneOf(schema_1.NAV_STYLES, t.layout.nav), 'layout.nav');
    need(oneOf(schema_1.MOTIFS, t.layout.motif), 'layout.motif');
    for (const id of schema_1.SCREEN_IDS) {
        const screen = t.screens[id];
        need(Boolean(screen), `screens.${id} is missing`);
        if (screen)
            need(oneOf(schema_1.SCREEN_LAYOUTS[id], screen.layout), `screens.${id}.layout is not one of ${schema_1.SCREEN_LAYOUTS[id].join(', ')}`);
    }
    const extraScreens = Object.keys(t.screens).filter((k) => !schema_1.SCREEN_IDS.includes(k));
    need(extraScreens.length === 0, `screens has unknown keys: ${extraScreens.join(', ')}`);
    const sections = t.screens.home?.sections ?? [];
    need(sections.length >= 3 && sections.length <= 6, 'screens.home.sections must list 3–6 sections');
    need(sections.every((x) => oneOf(schema_1.HOME_SECTIONS, x)), 'screens.home.sections has an unknown section');
    need(new Set(sections).size === sections.length, 'screens.home.sections repeats a section');
    need(oneOf(schema_1.PLAYER_OPTIONS, t.screens.player?.option), 'screens.player.option');
    need(oneOf(schema_1.PLAYER_TIMERS, t.screens.player?.timer), 'screens.player.timer');
    return out;
}
/* ══════════════════════════════════════════════════════════════════════════
   OVERRIDES
   ══════════════════════════════════════════════════════════════════════════ */
/**
 * An administrator's overrides, reduced to the declared keys with valid
 * values. Anything else is dropped silently: an unknown key is not an error
 * the person can act on, and a malformed colour is simply not applied.
 */
function normalizeOverrides(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        return {};
    const src = value;
    const out = {};
    const primary = typeof src.primaryColor === 'string' ? (0, color_1.normalizeHex)(src.primaryColor) : null;
    if (primary)
        out.primaryColor = primary;
    const accent = typeof src.accentColor === 'string' ? (0, color_1.normalizeHex)(src.accentColor) : null;
    if (accent)
        out.accentColor = accent;
    if (oneOf(schema_1.APPEARANCE_PREFERENCES, src.appearance))
        out.appearance = src.appearance;
    if (oneOf(schema_1.DENSITIES, src.density))
        out.density = src.density;
    return out;
}
function major(version) {
    return Number(version.split('.')[0]);
}
/**
 * A stored selection, reduced to exactly its declared keys — or null when it
 * is not a selection at all. `catalogue` supplies the templates this build
 * knows; compatibility says how the stored version relates to the shipped one.
 */
function normalizeDesignSelection(value, catalogue) {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        return null;
    const src = value;
    if (src.kind !== 'org-app-design')
        return null;
    if (src.schemaVersion !== schema_1.DESIGN_SCHEMA_VERSION)
        return null;
    if (typeof src.templateId !== 'string' || !SLUG.test(src.templateId))
        return null;
    if (typeof src.templateVersion !== 'string' || !SEMVER.test(src.templateVersion))
        return null;
    const selection = {
        kind: 'org-app-design',
        schemaVersion: schema_1.DESIGN_SCHEMA_VERSION,
        templateId: src.templateId,
        templateVersion: src.templateVersion,
        overrides: normalizeOverrides(src.overrides),
    };
    const template = catalogue.find((t) => t.meta.id === selection.templateId);
    let compatibility;
    if (!template)
        compatibility = 'unknown-template';
    else if (major(template.meta.version) !== major(selection.templateVersion))
        compatibility = 'major-changed';
    else
        compatibility = template.meta.version === selection.templateVersion ? 'exact' : 'compatible';
    return { selection, compatibility };
}
/** A fresh selection of a template, at the version this build ships. */
function selectionFor(template, overrides = {}) {
    return {
        kind: 'org-app-design',
        schemaVersion: schema_1.DESIGN_SCHEMA_VERSION,
        templateId: template.meta.id,
        templateVersion: template.meta.version,
        overrides: normalizeOverrides(overrides),
    };
}
//# sourceMappingURL=validate.js.map