"use strict";
/**
 * The catalogue: every template this build ships, in gallery order.
 *
 * The order is the brief's — five groups of four — and is the order the
 * gallery shows when no filter is applied. Ids are permanent: a stored
 * selection names one, so a template is never renamed, only versioned.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.LEARNING_TEMPLATES = exports.DIGITAL_TEMPLATES = exports.CONTEMPORARY_TEMPLATES = exports.PREMIUM_TEMPLATES = exports.NATURAL_TEMPLATES = exports.TEMPLATES = void 0;
exports.templateById = templateById;
exports.templatesIn = templatesIn;
exports.searchTemplates = searchTemplates;
const natural_1 = require("./natural");
Object.defineProperty(exports, "NATURAL_TEMPLATES", { enumerable: true, get: function () { return natural_1.NATURAL_TEMPLATES; } });
const premium_1 = require("./premium");
Object.defineProperty(exports, "PREMIUM_TEMPLATES", { enumerable: true, get: function () { return premium_1.PREMIUM_TEMPLATES; } });
const contemporary_1 = require("./contemporary");
Object.defineProperty(exports, "CONTEMPORARY_TEMPLATES", { enumerable: true, get: function () { return contemporary_1.CONTEMPORARY_TEMPLATES; } });
const digital_1 = require("./digital");
Object.defineProperty(exports, "DIGITAL_TEMPLATES", { enumerable: true, get: function () { return digital_1.DIGITAL_TEMPLATES; } });
const learning_1 = require("./learning");
Object.defineProperty(exports, "LEARNING_TEMPLATES", { enumerable: true, get: function () { return learning_1.LEARNING_TEMPLATES; } });
/* ══ Mirrored body ═══════════════════════════════════════════════════════════
 * Everything from this line down is copied byte for byte into central-be
 * (src/core/platform/design/). Edit it here, then copy it across;
 * `npm run safety:design-rules` in central-be fails on any difference.
 * ══════════════════════════════════════════════════════════════════════════ */
exports.TEMPLATES = [
    ...natural_1.NATURAL_TEMPLATES,
    ...premium_1.PREMIUM_TEMPLATES,
    ...contemporary_1.CONTEMPORARY_TEMPLATES,
    ...digital_1.DIGITAL_TEMPLATES,
    ...learning_1.LEARNING_TEMPLATES,
];
const BY_ID = new Map(exports.TEMPLATES.map((t) => [t.meta.id, t]));
function templateById(id) {
    return (id && BY_ID.get(id)) || null;
}
function templatesIn(category) {
    return category === 'all' ? [...exports.TEMPLATES] : exports.TEMPLATES.filter((t) => t.meta.category === category);
}
/**
 * Search by name, description, keywords and category label. Every word in the
 * query must match somewhere, so "dark navy" narrows rather than widens.
 */
function searchTemplates(query, pool = exports.TEMPLATES, categoryLabel = (id) => id) {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length)
        return [...pool];
    // A face key is jargon ("transitional"); search by what a person would type.
    const faceWords = (face) => ['serif', 'oldstyle', 'transitional', 'didone'].includes(face) ? `serif ${face}` : face === 'mono' ? 'mono monospace' : `sans ${face}`;
    return pool.filter((t) => {
        const haystack = [
            t.meta.name,
            t.meta.description,
            t.meta.keywords.join(' '),
            categoryLabel(t.meta.category),
            t.appearance.strategy === 'dark-only' ? 'dark' : t.appearance.strategy === 'adaptive' ? 'dark light' : 'light',
            faceWords(t.typography.faces.display),
            faceWords(t.typography.faces.text),
            t.surface.style,
            t.spacing.density,
        ]
            .join(' ')
            .toLowerCase();
        return words.every((w) => haystack.includes(w));
    });
}
//# sourceMappingURL=index.js.map