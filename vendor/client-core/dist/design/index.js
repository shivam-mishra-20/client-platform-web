"use strict";
/**
 * Design templates — the rules every surface of the Design Studio shares.
 *
 *   schema.ts      what a template and a selection are (types + enums)
 *   catalogue/     the twenty templates, as data
 *   resolve.ts     template + overrides → contrast-safe tokens
 *   validate.ts    template checks, override and selection normalizers
 *   lifecycle.ts   draft → submitted → approved → active, and nothing shorter
 *   audit.ts       every colour pairing a screen paints, and its contract
 *   activation.ts  the only path from a stored record to a live design
 *   tones.ts       the fixed status and subject colours
 *
 * Imported as `@platform/client-core/dist/design`, NOT from the package root:
 * the catalogue is twenty templates of data, and a web page that only checks a
 * permission should not load it.
 *
 * central-be mirrors schema, catalogue, validate and lifecycle byte for byte
 * (src/core/platform/design/) and `npm run safety:design-rules` there fails on
 * any difference — the same arrangement as the mobile build rules.
 *
 * No React. No React Native. No DOM.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
__exportStar(require("./schema"), exports);
__exportStar(require("./resolve"), exports);
__exportStar(require("./validate"), exports);
__exportStar(require("./lifecycle"), exports);
__exportStar(require("./catalogue"), exports);
__exportStar(require("./audit"), exports);
__exportStar(require("./activation"), exports);
__exportStar(require("./tones"), exports);
//# sourceMappingURL=index.js.map