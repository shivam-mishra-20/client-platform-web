/**
 * The fixed colours every design template shares — status and subject tones.
 *
 * ── Fixed on purpose ────────────────────────────────────────────────────────
 * A template chooses its brand, surfaces and type; it does not choose what
 * "danger" or "Chemistry" look like, because the same word has to mean the
 * same thing in every institute's app. These are the same values the mobile
 * app's own palette uses (client-platform-app/lib/design/palette.ts) — its
 * `npm run verify:design` fails if the two ever differ.
 *
 * ── Pure ────────────────────────────────────────────────────────────────────
 */
/** Status inks on light surfaces, each with its own tint. */
export declare const DESIGN_STATUS: {
    readonly success: "#166534";
    readonly successBg: "#DCFCE7";
    readonly danger: "#B91C1C";
    readonly dangerBg: "#FEE2E2";
    readonly warning: "#92400E";
    readonly warningBg: "#FEF3C7";
    readonly info: "#1D4ED8";
    readonly infoBg: "#DBEAFE";
};
export interface SubjectTone {
    bg: string;
    fg: string;
}
/** Subject tiles: "Physics is blue" holds in every template. */
export declare const SUBJECT_TONES: readonly SubjectTone[];
//# sourceMappingURL=tones.d.ts.map