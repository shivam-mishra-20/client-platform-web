"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.contrastPairings = contrastPairings;
exports.contrastFailures = contrastFailures;
const color_1 = require("../color");
/** Every pairing, passing or not. */
function contrastPairings(d) {
    const c = d.color;
    const out = [];
    const need = (label, fg, bgs, min) => {
        for (const bg of bgs)
            out.push({ label, fg, bg, ratio: (0, color_1.contrastRatio)(fg, bg), min });
    };
    const textBgs = [c.surface, c.canvas, c.surfaceAlt, ...c.cardComposites];
    need('Body text', c.text, [...textBgs, c.primarySoft, c.accentSoft], 4.5);
    need('Secondary text', c.textSecondary, [...textBgs, c.primarySoft, c.accentSoft], 4.5);
    need('Muted text', c.textMuted, [...textBgs, c.primarySoft, c.accentSoft], 4.5);
    need('Control borders', c.borderStrong, [c.surface, c.canvas], 3);
    need('Text on primary', c.onPrimary, [c.primary], 4.5);
    need('Brand text', c.primaryText, [...textBgs, c.primarySoft], 4.5);
    need('Brand strokes', c.primaryStroke, [c.surface, c.canvas, c.track], 3);
    need('Primary fill visible', c.primary, [c.surface, c.canvas], 1.4);
    need('Text on accent', c.onAccent, [c.accent], 4.5);
    need('Accent text', c.accentText, [...textBgs, c.accentSoft], 4.5);
    need('Accent strokes', c.accentStroke, [c.surface, c.canvas, c.track], 3);
    need('Text on bands', c.onInverse, [c.inverse], 4.5);
    need('Muted text on bands', c.inverseMuted, [c.inverse], 4.5);
    need('Rules on bands', c.inverseAccent, [c.inverse], 3);
    need('Active state on bands', c.bandIndicator, [c.inverse], 3);
    need('Label on band active state', c.onBandIndicator, [c.bandIndicator], 4.5);
    need('Text on gradient', c.onGradient, c.gradient, 4.5);
    const soft = { success: c.successSoft, warning: c.warningSoft, danger: c.dangerSoft, info: c.infoSoft };
    for (const s of ['success', 'warning', 'danger', 'info']) {
        need(`Status: ${s}`, c[s], [soft[s], c.surface, c.canvas], 4.5);
    }
    need('Navigation labels', c.navText, [c.nav], 4.5);
    need('Active tab indicator', c.navIndicator, [c.nav], 3);
    need('Active tab label', c.onNavIndicator, [c.navIndicator], 4.5);
    need('Active tab text', c.navActiveText, [c.nav], 4.5);
    need('Active tab on tint', c.onNavSoft, [c.navSoft], 4.5);
    c.chart.forEach((series, i) => need(`Chart series ${i + 1}`, series, [c.surface, ...c.cardComposites], 3));
    c.subjects.forEach((tone, i) => need(`Subject tone ${i + 1}`, tone.fg, [tone.bg], 4.5));
    return out;
}
/** Only the pairings that fail. Empty is the goal. */
function contrastFailures(d) {
    return contrastPairings(d).filter((p) => p.ratio < p.min - 1e-9);
}
//# sourceMappingURL=audit.js.map