"use strict";
/**
 * The design-template schema — what an organization can choose between in the
 * Design Studio, as plain serializable data.
 *
 * ── What a template is, and what it is not ──────────────────────────────────
 * A template is a CURATED design system the product owns: a palette, a type
 * system, a spacing rhythm, surface and component treatments, and a layout for
 * every supported screen. An organization picks one and may adjust a short,
 * validated list of things on top (`DesignOverrides`). It never supplies the
 * design itself.
 *
 * That keeps the rule `tokens.ts` states intact — legibility belongs to the
 * product, not the customer. Twenty templates are twenty designs the product
 * has checked (`npm run verify:design`); an institute choosing among them is
 * branding, not a licence to redesign the type scale.
 *
 * ── Only data ───────────────────────────────────────────────────────────────
 * Every field is an enum member, a `#rrggbb` hex, a bounded number or short
 * text. There is no function, no component, no style object and no CSS string
 * anywhere in a template or a selection — so a selection can be stored by the
 * server, sent to a device and rendered there without trusting whoever wrote
 * it. The renderer maps each enum to code it already ships.
 *
 * ── Pure ────────────────────────────────────────────────────────────────────
 * No React, no React Native, no DOM. Shared by the app, the web Design Studio
 * and the console through this package; central-be keeps a byte-for-byte
 * mirror for its own validation (`npm run safety:design-rules` there).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.APPEARANCE_PREFERENCES = exports.MOTIFS = exports.NAV_STYLES = exports.HEADER_STYLES = exports.NOTICE_STYLES = exports.LOADING_STYLES = exports.EMPTY_STYLES = exports.AVATAR_STYLES = exports.DIVIDER_STYLES = exports.SECTION_TITLE_STYLES = exports.LIST_STYLES = exports.CHART_STYLES = exports.PROGRESS_STYLES = exports.ICON_TONES = exports.ICON_CONTAINERS = exports.ICON_SETS = exports.BADGE_STYLES = exports.PRESS_STYLES = exports.BUTTON_FILLS = exports.BUTTON_SHAPES = exports.SURFACE_STYLES = exports.DENSITIES = exports.WEIGHTS = exports.FONT_KEYS = exports.STATUS_STYLES = exports.APPEARANCE_STRATEGIES = exports.CATEGORIES = exports.CATEGORY_IDS = exports.PLAYER_TIMERS = exports.PLAYER_OPTIONS = exports.HOME_SECTIONS = exports.SCREEN_LAYOUTS = exports.SCREEN_IDS = exports.DESIGN_SCHEMA_VERSION = void 0;
/* ══ Mirrored body ═══════════════════════════════════════════════════════════
 * Everything from this line down is copied byte for byte into central-be
 * (src/core/platform/design/). Edit it here, then copy it across;
 * `npm run safety:design-rules` in central-be fails on any difference.
 * ══════════════════════════════════════════════════════════════════════════ */
/** Bumped only when a stored selection would be read differently. */
exports.DESIGN_SCHEMA_VERSION = 1;
/* ══════════════════════════════════════════════════════════════════════════
   SCREENS
   ══════════════════════════════════════════════════════════════════════════ */
/** The screens every template must lay out. */
exports.SCREEN_IDS = [
    'home',
    'exams',
    'waiting',
    'player',
    'results',
    'progress',
    'timetable',
    'attendance',
    'resources',
    'alerts',
    'profile',
    'parent',
];
/** The composition each screen may take. Every template picks one per screen. */
exports.SCREEN_LAYOUTS = {
    home: ['focus', 'hero', 'editorial', 'bento', 'dashboard', 'grid', 'flow', 'layers', 'progress', 'chapters', 'bulletin', 'tasks'],
    exams: ['cards', 'rows', 'tickets', 'timeline', 'grouped'],
    waiting: ['checklist', 'countdown', 'document'],
    player: ['standard'],
    results: ['score-hero', 'report-card', 'scoreboard', 'editorial'],
    progress: ['rings', 'bars', 'chart-first', 'heatmap'],
    timetable: ['agenda', 'timeline', 'blocks', 'table'],
    attendance: ['calendar', 'ring-summary', 'ledger', 'strip'],
    resources: ['shelf', 'list', 'grid', 'chapters'],
    alerts: ['feed', 'board', 'inbox', 'bulletin'],
    profile: ['centered', 'banner', 'id-card', 'list'],
    parent: ['summary', 'report', 'cards'],
};
/** The blocks Home is assembled from; a template orders them. */
exports.HOME_SECTIONS = ['hero', 'stats', 'subjects', 'upcoming', 'schedule', 'results', 'notices', 'tasks', 'resources'];
/**
 * The exam player is the one screen whose composition is NOT a template
 * choice: question, options and navigation stay where every student expects
 * them. A template may only restyle the option marker and the timer.
 */
exports.PLAYER_OPTIONS = ['letter-circle', 'letter-square', 'radio', 'outline-row'];
exports.PLAYER_TIMERS = ['pill', 'text', 'bar'];
/* ══════════════════════════════════════════════════════════════════════════
   IDENTITY
   ══════════════════════════════════════════════════════════════════════════ */
exports.CATEGORY_IDS = ['natural', 'premium', 'contemporary', 'digital', 'learning'];
exports.CATEGORIES = [
    { id: 'natural', label: 'Natural & Minimal', description: 'Calm surfaces, organic tones, generous space.' },
    { id: 'premium', label: 'Premium & Professional', description: 'Structured, typographic, institutional.' },
    { id: 'contemporary', label: 'Contemporary & Expressive', description: 'Colour-led, friendly, modern.' },
    { id: 'digital', label: 'Modern Digital', description: 'Depth, contrast and digital-native detail.' },
    { id: 'learning', label: 'Learning-Centred', description: 'Built around how students study and plan.' },
];
/* ══════════════════════════════════════════════════════════════════════════
   COLOUR
   ══════════════════════════════════════════════════════════════════════════ */
exports.APPEARANCE_STRATEGIES = ['light-only', 'dark-only', 'adaptive'];
exports.STATUS_STYLES = ['standard', 'earthy'];
/* ══════════════════════════════════════════════════════════════════════════
   TYPE
   ══════════════════════════════════════════════════════════════════════════ */
/**
 * Typeface FAMILIES by character, not font files.
 *
 * `rounded` is Nunito, already bundled. Every other key maps to faces the
 * platform ships (Georgia / Palatino / Avenir Next / Helvetica Neue / Menlo on
 * iOS and the web, Noto Serif / Roboto / condensed / mono on Android), so a
 * template adds no font dependency and nothing to download. Android has fewer
 * faces, so two serif keys can look alike there — the scale, weight, case and
 * tracking still differ, which is most of what makes type read differently.
 */
exports.FONT_KEYS = [
    'rounded',
    'humanist',
    'grotesk',
    'geometric',
    'condensed',
    'serif',
    'oldstyle',
    'transitional',
    'didone',
    'mono',
];
exports.WEIGHTS = ['400', '500', '600', '700', '800', '900'];
/* ══════════════════════════════════════════════════════════════════════════
   SPACE, SHAPE, SURFACE
   ══════════════════════════════════════════════════════════════════════════ */
exports.DENSITIES = ['compact', 'regular', 'airy'];
exports.SURFACE_STYLES = [
    'flat', // no chrome beyond an optional hairline
    'outlined', // a border does the separating
    'raised', // soft shadow
    'glass', // translucent over a soft backdrop
    'offset', // hard offset shadow and a heavy border
    'paper', // a sheet on a sheet
    'framed', // double rule
    'tonal', // filled with a quiet tint, no border
    'bracket', // hairline with corner marks
    'bound', // a book cover: a darker spine down the leading edge
];
/* ══════════════════════════════════════════════════════════════════════════
   COMPONENTS
   ══════════════════════════════════════════════════════════════════════════ */
exports.BUTTON_SHAPES = ['pill', 'rounded', 'square'];
exports.BUTTON_FILLS = ['solid', 'gradient', 'offset'];
exports.PRESS_STYLES = ['scale', 'dim', 'sink'];
exports.BADGE_STYLES = ['soft-pill', 'solid-pill', 'outline', 'tag', 'dot', 'stamp', 'block', 'kicker'];
exports.ICON_SETS = ['outline', 'filled', 'sharp'];
exports.ICON_CONTAINERS = ['none', 'circle', 'squircle', 'square', 'leaf', 'arch', 'ring', 'frame'];
exports.ICON_TONES = ['soft', 'solid', 'plain'];
exports.PROGRESS_STYLES = ['ring', 'bar', 'segmented', 'steps', 'arc', 'numeric', 'dots', 'gradient-bar'];
exports.CHART_STYLES = ['bars', 'columns', 'line', 'dots', 'lollipop'];
exports.LIST_STYLES = ['cards', 'rows', 'timeline', 'ledger', 'articles', 'numbered', 'tasks'];
exports.SECTION_TITLE_STYLES = ['plain', 'overline', 'rule', 'numbered', 'ornament', 'centered', 'kicker', 'bar'];
exports.DIVIDER_STYLES = ['hairline', 'thick', 'double', 'dotted'];
exports.AVATAR_STYLES = ['circle', 'squircle', 'square', 'monogram'];
exports.EMPTY_STYLES = ['icon', 'typographic', 'framed', 'illustrated'];
exports.LOADING_STYLES = ['skeleton', 'bar', 'dots'];
exports.NOTICE_STYLES = ['banner', 'card', 'inline', 'stripe'];
/* ══════════════════════════════════════════════════════════════════════════
   CHROME
   ══════════════════════════════════════════════════════════════════════════ */
exports.HEADER_STYLES = [
    'minimal',
    'greeting',
    'banner',
    'wave',
    'masthead',
    'letterhead',
    'band',
    'crest',
    'index',
    'centered',
    'compact',
    'block',
    'gradient',
    'announcement',
    'hud',
    'split',
    'bookshelf',
    'burst',
    'glass',
];
exports.NAV_STYLES = [
    'floating-pill',
    'floating-icons',
    'docked',
    'docked-pill',
    'bordered',
    'boxed',
    'underline',
    'glass-dock',
    'notched',
    'segmented',
    'minimal-dots',
    'bookmark',
];
exports.MOTIFS = ['none', 'leaf', 'paper', 'waves', 'grid', 'orbs', 'rules', 'arches', 'blobs', 'confetti', 'circuit', 'spines'];
/* ══════════════════════════════════════════════════════════════════════════
   WHAT AN ORGANIZATION MAY CHANGE
   ══════════════════════════════════════════════════════════════════════════ */
exports.APPEARANCE_PREFERENCES = ['light', 'dark', 'system'];
//# sourceMappingURL=schema.js.map