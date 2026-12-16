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
/** Bumped only when a stored selection would be read differently. */
export declare const DESIGN_SCHEMA_VERSION: 1;
/** The screens every template must lay out. */
export declare const SCREEN_IDS: readonly ["home", "exams", "waiting", "player", "results", "progress", "timetable", "attendance", "resources", "alerts", "profile", "parent"];
export type ScreenId = (typeof SCREEN_IDS)[number];
/** The composition each screen may take. Every template picks one per screen. */
export declare const SCREEN_LAYOUTS: {
    readonly home: readonly ["focus", "hero", "editorial", "bento", "dashboard", "grid", "flow", "layers", "progress", "chapters", "bulletin", "tasks"];
    readonly exams: readonly ["cards", "rows", "tickets", "timeline", "grouped"];
    readonly waiting: readonly ["checklist", "countdown", "document"];
    readonly player: readonly ["standard"];
    readonly results: readonly ["score-hero", "report-card", "scoreboard", "editorial"];
    readonly progress: readonly ["rings", "bars", "chart-first", "heatmap"];
    readonly timetable: readonly ["agenda", "timeline", "blocks", "table"];
    readonly attendance: readonly ["calendar", "ring-summary", "ledger", "strip"];
    readonly resources: readonly ["shelf", "list", "grid", "chapters"];
    readonly alerts: readonly ["feed", "board", "inbox", "bulletin"];
    readonly profile: readonly ["centered", "banner", "id-card", "list"];
    readonly parent: readonly ["summary", "report", "cards"];
};
export type ScreenLayout<S extends ScreenId> = (typeof SCREEN_LAYOUTS)[S][number];
/** The blocks Home is assembled from; a template orders them. */
export declare const HOME_SECTIONS: readonly ["hero", "stats", "subjects", "upcoming", "schedule", "results", "notices", "tasks", "resources"];
export type HomeSection = (typeof HOME_SECTIONS)[number];
/**
 * The exam player is the one screen whose composition is NOT a template
 * choice: question, options and navigation stay where every student expects
 * them. A template may only restyle the option marker and the timer.
 */
export declare const PLAYER_OPTIONS: readonly ["letter-circle", "letter-square", "radio", "outline-row"];
export declare const PLAYER_TIMERS: readonly ["pill", "text", "bar"];
export interface ScreenConfigs {
    home: {
        layout: ScreenLayout<'home'>;
        sections: HomeSection[];
    };
    exams: {
        layout: ScreenLayout<'exams'>;
    };
    waiting: {
        layout: ScreenLayout<'waiting'>;
    };
    player: {
        layout: ScreenLayout<'player'>;
        option: (typeof PLAYER_OPTIONS)[number];
        timer: (typeof PLAYER_TIMERS)[number];
    };
    results: {
        layout: ScreenLayout<'results'>;
    };
    progress: {
        layout: ScreenLayout<'progress'>;
    };
    timetable: {
        layout: ScreenLayout<'timetable'>;
    };
    attendance: {
        layout: ScreenLayout<'attendance'>;
    };
    resources: {
        layout: ScreenLayout<'resources'>;
    };
    alerts: {
        layout: ScreenLayout<'alerts'>;
    };
    profile: {
        layout: ScreenLayout<'profile'>;
    };
    parent: {
        layout: ScreenLayout<'parent'>;
    };
}
export declare const CATEGORY_IDS: readonly ["natural", "premium", "contemporary", "digital", "learning"];
export type CategoryId = (typeof CATEGORY_IDS)[number];
export declare const CATEGORIES: readonly {
    id: CategoryId;
    label: string;
    description: string;
}[];
export interface TemplateMeta {
    /** Stable slug — what a stored selection refers to. Never renamed. */
    id: string;
    name: string;
    category: CategoryId;
    /** One sentence for the gallery card. */
    description: string;
    /** Three or four words describing the feel, for search. */
    keywords: string[];
    /** The template's own semver. Major = a stored selection may look different. */
    version: string;
    compatibility: {
        schema: typeof DESIGN_SCHEMA_VERSION;
        /** The oldest app build whose renderer knows every variant used here. */
        minAppVersion: string;
    };
}
export declare const APPEARANCE_STRATEGIES: readonly ["light-only", "dark-only", "adaptive"];
export interface AppearanceStrategy {
    strategy: (typeof APPEARANCE_STRATEGIES)[number];
    /** The mode shown first, and used when the device expresses no preference. */
    default: 'light' | 'dark';
    /** Why this strategy — shown in the preview, so a light-only choice reads as intended. */
    note: string;
}
export declare const STATUS_STYLES: readonly ["standard", "earthy"];
/**
 * The colours a template author writes. Everything else — text on the brand,
 * tints, strokes, navigation states, status inks — is DERIVED by the resolver
 * against the contrast each job needs, so an organization's own primary colour
 * can replace this one and still produce a legible app.
 */
export interface SeedPalette {
    canvas: string;
    surface: string;
    /** Quiet fills inside a surface: skeletons, inactive segments, wells. */
    surfaceAlt: string;
    text: string;
    textSecondary: string;
    /** Decorative dividers. Control boundaries are derived from it. */
    border: string;
    primary: string;
    accent: string;
    /** A deep band for headers and hero blocks. Defaults to a deepened primary. */
    inverse?: string;
    /** Two stops, used only where a template's components ask for a gradient. */
    gradient?: [string, string];
    /** Soft background shapes (glass, orbs). At most three. */
    backdrop?: string[];
    /** Chart series. At most four; derived from primary/accent when absent. */
    chart?: string[];
    /** The navigation surface. Defaults to `surface`. */
    nav?: string;
    status?: (typeof STATUS_STYLES)[number];
}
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
export declare const FONT_KEYS: readonly ["rounded", "humanist", "grotesk", "geometric", "condensed", "serif", "oldstyle", "transitional", "didone", "mono"];
export type FontKey = (typeof FONT_KEYS)[number];
export declare const WEIGHTS: readonly ["400", "500", "600", "700", "800", "900"];
export type Weight = (typeof WEIGHTS)[number];
export interface TypographyTokens {
    faces: {
        /** Greetings, scores, screen titles. */
        display: FontKey;
        /** Body copy, list items, questions. */
        text: FontKey;
        /** Overlines, chips, badges, navigation. */
        label: FontKey;
        /** Big figures and the timer. */
        numeric: FontKey;
    };
    weights: {
        display: Weight;
        heading: Weight;
        text: Weight;
        strong: Weight;
        label: Weight;
    };
    /** Point sizes. Bounded by the validator; the player has its own floor. */
    sizes: {
        display: number;
        title: number;
        heading: number;
        subheading: number;
        body: number;
        small: number;
        caption: number;
        stat: number;
    };
    /** Body line height as a multiple of size. */
    leading: number;
    /** Display line height as a multiple of size. */
    displayLeading: number;
    tracking: {
        display: number;
        label: number;
    };
    labelCase: 'upper' | 'none';
    /** Editorial templates set display type in italic. */
    displayItalic: boolean;
}
export declare const DENSITIES: readonly ["compact", "regular", "airy"];
export type Density = (typeof DENSITIES)[number];
export interface SpacingTokens {
    /** The template's native rhythm — a label for the gallery, and the default. */
    density: Density;
    gutter: number;
    gap: number;
    cardPad: number;
    section: number;
}
/** A radius, or four (top-left, top-right, bottom-right, bottom-left) for organic shapes. */
export type Corner = number | [number, number, number, number];
export interface ShapeTokens {
    card: Corner;
    hero: Corner;
    /** Buttons and inputs. 999 is a pill. */
    control: number;
    chip: number;
    icon: Corner;
    sheet: number;
}
export declare const SURFACE_STYLES: readonly ["flat", "outlined", "raised", "glass", "offset", "paper", "framed", "tonal", "bracket", "bound"];
export interface SurfaceTokens {
    style: (typeof SURFACE_STYLES)[number];
    borderWidth: number;
    /** 0–3. What `raised` and `glass` lift by. */
    elevation: number;
    /** `glass` only: how much of the surface colour shows (0.55–0.92). */
    glassOpacity?: number;
    /** `offset` only: the hard shadow's distance. */
    offset?: number;
}
export declare const BUTTON_SHAPES: readonly ["pill", "rounded", "square"];
export declare const BUTTON_FILLS: readonly ["solid", "gradient", "offset"];
export declare const PRESS_STYLES: readonly ["scale", "dim", "sink"];
export declare const BADGE_STYLES: readonly ["soft-pill", "solid-pill", "outline", "tag", "dot", "stamp", "block", "kicker"];
export declare const ICON_SETS: readonly ["outline", "filled", "sharp"];
export declare const ICON_CONTAINERS: readonly ["none", "circle", "squircle", "square", "leaf", "arch", "ring", "frame"];
export declare const ICON_TONES: readonly ["soft", "solid", "plain"];
export declare const PROGRESS_STYLES: readonly ["ring", "bar", "segmented", "steps", "arc", "numeric", "dots", "gradient-bar"];
export declare const CHART_STYLES: readonly ["bars", "columns", "line", "dots", "lollipop"];
export declare const LIST_STYLES: readonly ["cards", "rows", "timeline", "ledger", "articles", "numbered", "tasks"];
export declare const SECTION_TITLE_STYLES: readonly ["plain", "overline", "rule", "numbered", "ornament", "centered", "kicker", "bar"];
export declare const DIVIDER_STYLES: readonly ["hairline", "thick", "double", "dotted"];
export declare const AVATAR_STYLES: readonly ["circle", "squircle", "square", "monogram"];
export declare const EMPTY_STYLES: readonly ["icon", "typographic", "framed", "illustrated"];
export declare const LOADING_STYLES: readonly ["skeleton", "bar", "dots"];
export declare const NOTICE_STYLES: readonly ["banner", "card", "inline", "stripe"];
export interface ComponentVariants {
    button: {
        shape: (typeof BUTTON_SHAPES)[number];
        fill: (typeof BUTTON_FILLS)[number];
        case: 'upper' | 'none';
        pressed: (typeof PRESS_STYLES)[number];
    };
    badge: (typeof BADGE_STYLES)[number];
    icon: {
        set: (typeof ICON_SETS)[number];
        container: (typeof ICON_CONTAINERS)[number];
        tone: (typeof ICON_TONES)[number];
    };
    progress: (typeof PROGRESS_STYLES)[number];
    chart: (typeof CHART_STYLES)[number];
    list: (typeof LIST_STYLES)[number];
    sectionTitle: (typeof SECTION_TITLE_STYLES)[number];
    divider: (typeof DIVIDER_STYLES)[number];
    avatar: (typeof AVATAR_STYLES)[number];
    states: {
        empty: (typeof EMPTY_STYLES)[number];
        loading: (typeof LOADING_STYLES)[number];
        notice: (typeof NOTICE_STYLES)[number];
    };
}
export declare const HEADER_STYLES: readonly ["minimal", "greeting", "banner", "wave", "masthead", "letterhead", "band", "crest", "index", "centered", "compact", "block", "gradient", "announcement", "hud", "split", "bookshelf", "burst", "glass"];
export declare const NAV_STYLES: readonly ["floating-pill", "floating-icons", "docked", "docked-pill", "bordered", "boxed", "underline", "glass-dock", "notched", "segmented", "minimal-dots", "bookmark"];
export declare const MOTIFS: readonly ["none", "leaf", "paper", "waves", "grid", "orbs", "rules", "arches", "blobs", "confetti", "circuit", "spines"];
export interface LayoutVariants {
    /** Home's header. Other screens use a plainer header in the same voice. */
    header: (typeof HEADER_STYLES)[number];
    nav: (typeof NAV_STYLES)[number];
    /** Decoration behind headers and heroes. Never behind body text, never in the player. */
    motif: (typeof MOTIFS)[number];
}
export interface DesignTemplate {
    schemaVersion: typeof DESIGN_SCHEMA_VERSION;
    meta: TemplateMeta;
    appearance: AppearanceStrategy;
    colors: {
        light?: SeedPalette;
        dark?: SeedPalette;
    };
    typography: TypographyTokens;
    spacing: SpacingTokens;
    shape: ShapeTokens;
    surface: SurfaceTokens;
    components: ComponentVariants;
    layout: LayoutVariants;
    screens: ScreenConfigs;
}
export declare const APPEARANCE_PREFERENCES: readonly ["light", "dark", "system"];
export type AppearancePreference = (typeof APPEARANCE_PREFERENCES)[number];
/**
 * The whole list. Each is validated and each passes through the same contrast
 * derivation as the template's own colours, so no override can make text
 * unreadable — a pale brand is deepened for text exactly as `skin.ts` does.
 */
export interface DesignOverrides {
    primaryColor?: string;
    accentColor?: string;
    appearance?: AppearancePreference;
    density?: Density;
}
//# sourceMappingURL=schema.d.ts.map