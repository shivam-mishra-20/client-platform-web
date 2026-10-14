/**
 * The contrast audit — every colour pairing a template screen paints, with
 * the contract it must meet.
 *
 * One definition, two callers: `npm run verify:design` runs it over every
 * template, mode and hostile override at build time, and the Design Studio
 * runs it live over the colours an administrator is trying, so "every pairing
 * passes" on the customize panel is the same claim the build makes.
 *
 * ── Pure ────────────────────────────────────────────────────────────────────
 */
import type { ResolvedDesign } from './resolve';
export interface ContrastPairing {
    label: string;
    fg: string;
    bg: string;
    ratio: number;
    min: number;
}
/** Every pairing, passing or not. */
export declare function contrastPairings(d: ResolvedDesign): ContrastPairing[];
/** Only the pairings that fail. Empty is the goal. */
export declare function contrastFailures(d: ResolvedDesign): ContrastPairing[];
//# sourceMappingURL=audit.d.ts.map