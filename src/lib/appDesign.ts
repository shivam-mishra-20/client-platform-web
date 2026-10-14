/**
 * The institute's app design (`/api/org-admin/app-design`) — the Design
 * Studio's server half.
 *
 * An administrator saves a design as a draft, submits it, and may withdraw a
 * submission. Nothing here changes the app: platform staff approve and
 * activate a design from the console, and only an activated design is
 * compiled into the organization's next app build. The server keeps only a
 * template reference and four overrides — never tokens, styles or code — and
 * re-checks every move against the shared lifecycle rules.
 */

import { apiFetch } from './api';
import type { DesignOverrides, DesignSelection, DesignStage } from '@platform/client-core/dist/design';

export interface DesignTemplateSummary {
  id: string;
  name: string;
  category: string;
  categoryLabel: string;
  description: string;
  version: string;
  appearance: string;
}

export interface DesignHistoryItem {
  action: string;
  from: DesignStage;
  to: DesignStage;
  actor: 'org-admin' | 'platform-admin' | 'system';
  actorEmail?: string | null;
  note?: string | null;
  templateId?: string | null;
  at: string;
}

export interface DesignRequestView {
  id: string;
  orgId: string;
  organizationName: string;
  organizationSlug: string;
  stage: DesignStage;
  stageLabel: string;
  stageDetail: string;
  revision: number;
  selection: DesignSelection;
  template: DesignTemplateSummary | null;
  /** How the stored template version relates to the one this server ships. */
  compatibility: 'exact' | 'compatible' | 'major-changed' | 'unknown-template';
  history: DesignHistoryItem[];
  submittedAt: string | null;
  submittedByEmail: string | null;
  decidedAt: string | null;
  decidedByEmail: string | null;
  decisionNote: string | null;
  activatedAt: string | null;
  activatedByEmail: string | null;
  supersededAt: string | null;
  builds: { buildId: string; buildNumber?: number; artifactType?: string; startedAt: string }[];
  actions: { orgAdmin: string[]; platform: string[] };
  createdAt: string;
  updatedAt: string;
}

export interface ActiveDesignView {
  requestId: string;
  selection: DesignSelection;
  template: DesignTemplateSummary | null;
  compatibility: string;
  activatedAt: string | null;
  activatedByEmail: string | null;
}

export interface OrgDesignState {
  /** The request being worked on — at most one per organization. */
  current: DesignRequestView | null;
  /** What this organization's app builds compile in now. */
  active: ActiveDesignView | null;
  /** Closed requests, newest first. */
  history: DesignRequestView[];
  /** The catalogue the server validates against. */
  templates: { id: string; version: string }[];
}

const json = (body: unknown) => ({ body: JSON.stringify(body) });

export const appDesign = {
  state: () => apiFetch('/org-admin/app-design') as Promise<OrgDesignState>,
  /** Only the template and the overrides are sent; the server sets the rest. */
  saveDraft: (body: { templateId: string; overrides: DesignOverrides }) =>
    apiFetch('/org-admin/app-design/draft', { method: 'PUT', ...json(body) }) as Promise<{ request: DesignRequestView }>,
  submit: (note?: string) =>
    apiFetch('/org-admin/app-design/submit', { method: 'POST', ...json({ note: note?.trim() || undefined }) }) as Promise<{
      request: DesignRequestView;
    }>,
  withdraw: () => apiFetch('/org-admin/app-design/withdraw', { method: 'POST' }) as Promise<{ request: DesignRequestView }>,
};

/** True when two selections would build the same app. */
export function sameSelection(
  a: { templateId: string; overrides: DesignOverrides } | null | undefined,
  b: { templateId: string; overrides: DesignOverrides } | null | undefined,
): boolean {
  if (!a || !b) return false;
  if (a.templateId !== b.templateId) return false;
  const keys = ['primaryColor', 'accentColor', 'appearance', 'density'] as const;
  return keys.every((k) => (a.overrides[k] ?? null) === (b.overrides[k] ?? null));
}
