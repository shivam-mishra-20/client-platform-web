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
import { DESIGN_SCHEMA_VERSION, type DesignOverrides, type DesignTemplate } from './schema';
/**
 * True when a value is JSON all the way down: no function, no class instance,
 * no symbol, no non-finite number. A template is stored and transmitted, so
 * anything JSON cannot carry is either a bug or something smuggled in.
 */
export declare function isPlainData(value: unknown, depth?: number): boolean;
/**
 * Every problem with a template, as sentences. Empty means valid.
 *
 * Bounds are design bounds, not type bounds: a body size of 11 is a number,
 * and it is also a template that fails a student reading on a bus.
 */
export declare function validateTemplate(t: DesignTemplate): string[];
/**
 * An administrator's overrides, reduced to the declared keys with valid
 * values. Anything else is dropped silently: an unknown key is not an error
 * the person can act on, and a malformed colour is simply not applied.
 */
export declare function normalizeOverrides(value: unknown): DesignOverrides;
/**
 * What an organization's choice IS, as stored: a template reference, the
 * template version it was made against, and the overrides. Never the tokens —
 * a stored selection re-resolves against the template the device ships, so a
 * contrast fix in a template reaches every organization using it.
 */
export interface DesignSelection {
    kind: 'org-app-design';
    schemaVersion: typeof DESIGN_SCHEMA_VERSION;
    templateId: string;
    templateVersion: string;
    overrides: DesignOverrides;
}
export type SelectionCompatibility = 
/** Same template, same major version: renders as chosen. */
'exact'
/** Same template, newer minor/patch: renders with the template's fixes. */
 | 'compatible'
/** The template's major version changed: it may look different from what was approved. */
 | 'major-changed'
/** The template is not in this build. */
 | 'unknown-template';
/**
 * A stored selection, reduced to exactly its declared keys — or null when it
 * is not a selection at all. `catalogue` supplies the templates this build
 * knows; compatibility says how the stored version relates to the shipped one.
 */
export declare function normalizeDesignSelection(value: unknown, catalogue: readonly DesignTemplate[]): {
    selection: DesignSelection;
    compatibility: SelectionCompatibility;
} | null;
/** A fresh selection of a template, at the version this build ships. */
export declare function selectionFor(template: DesignTemplate, overrides?: unknown): DesignSelection;
//# sourceMappingURL=validate.d.ts.map