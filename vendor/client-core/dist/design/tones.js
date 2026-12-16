"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.SUBJECT_TONES = exports.DESIGN_STATUS = void 0;
/** Status inks on light surfaces, each with its own tint. */
exports.DESIGN_STATUS = {
    success: '#166534',
    successBg: '#DCFCE7',
    danger: '#B91C1C',
    dangerBg: '#FEE2E2',
    warning: '#92400E',
    warningBg: '#FEF3C7',
    info: '#1D4ED8',
    infoBg: '#DBEAFE',
};
/** Subject tiles: "Physics is blue" holds in every template. */
exports.SUBJECT_TONES = [
    { bg: '#E0ECFF', fg: '#1E3A8A' }, // blue
    { bg: '#FFE8D6', fg: '#7C2D12' }, // orange
    { bg: '#E8E0FF', fg: '#4C1D95' }, // purple
    { bg: '#DCF5E7', fg: '#14532D' }, // green
    { bg: '#FEF3C7', fg: '#92400E' }, // amber
];
//# sourceMappingURL=tones.js.map