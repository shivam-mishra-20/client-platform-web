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
export * from './schema';
export * from './resolve';
export * from './validate';
export * from './lifecycle';
export * from './catalogue';
export * from './audit';
export * from './activation';
export * from './tones';
//# sourceMappingURL=index.d.ts.map