/**
 * Which design a device should paint — the ONLY way a template reaches an
 * organization's live app.
 *
 * This function turns a design record into a resolved design, and it returns
 * one for exactly one stage: `active`. A draft, a submission, an approval
 * waiting for activation, a rejection, a malformed record or a template this
 * build does not ship all return null — and null means "keep the app's
 * default theme". Selecting a template in the gallery therefore cannot change
 * anyone's app, by construction rather than by convention.
 *
 * In the app, the record is the selection platform staff ACTIVATED, compiled
 * into the organization's build (client-platform-app lib/design/liveDesign.ts
 * passes it here as an active record). The tenant theme takes its colours
 * (`designToTheme`) and the student and parent tabs render its screens
 * (`DesignScope`). A device never fetches a design: what an installed app
 * looks like changes only with a new build.
 *
 * ── Pure ────────────────────────────────────────────────────────────────────
 */

import type { DesignTemplate } from './schema';
import { resolveDesign, type Mode, type ResolvedDesign } from './resolve';
import { normalizeDesignSelection } from './validate';
import { DESIGN_STAGES, type DesignStage } from './lifecycle';

export interface ActiveDesign {
  design: ResolvedDesign;
  /** True when the template changed major version since it was approved. */
  needsReapproval: boolean;
}

export function activeDesignFor(
  record: unknown,
  catalogue: readonly DesignTemplate[],
  options: { system?: Mode | null } = {},
): ActiveDesign | null {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  const src = record as Record<string, unknown>;
  const stage = src.stage as DesignStage;
  if (!(DESIGN_STAGES as readonly string[]).includes(String(stage)) || stage !== 'active') return null;

  const normalized = normalizeDesignSelection(src.selection, catalogue);
  if (!normalized || normalized.compatibility === 'unknown-template') return null;
  const template = catalogue.find((t) => t.meta.id === normalized.selection.templateId);
  if (!template) return null;

  return {
    design: resolveDesign(template, normalized.selection.overrides, { system: options.system }),
    needsReapproval: normalized.compatibility === 'major-changed',
  };
}
