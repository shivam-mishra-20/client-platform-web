/**
 * The institute's own administration API (`/api/org-admin`).
 *
 * Every call acts on the signed-in administrator's OWN organization — the
 * server takes it from the session, and no function here accepts one. What the
 * administrator may do is decided per call by the server's permission checks;
 * `capabilities()` only tells the screens which actions to offer.
 */

import { apiFetch } from './api';

export interface OrgCapabilities {
  profile: boolean;
  branding: boolean;
  /** Save and submit app designs (same permission as branding). */
  design?: boolean;
  registration: boolean;
  configuration: boolean;
  guardians: boolean;
  audit: boolean;
  settings: boolean;
  invite: boolean;
}

export interface OrgProfile {
  name: string;
  slug: string;
  profile: Partial<Record<'contactName' | 'contactEmail' | 'contactPhone' | 'website' | 'address' | 'city' | 'state' | 'country', string>>;
  locale: { timezone?: string; currency?: string; language?: string };
}

export interface BrandingView {
  branding: Record<string, string>;
  appExperience: {
    shortName: string;
    authCopy: { welcomeTitle: string; welcomeSubtitle: string; loginMessage: string };
    palette: Record<string, string>;
  };
  effects: Record<string, { web: string; app: string }>;
  lastAppBuild: { number?: number; at?: string; audience?: string } | null;
  buildsBy: 'platform';
}

export type RegistrationPolicy = 'invite' | 'approval' | 'open';
export type RegistrationRole = 'student' | 'teacher' | 'parent';

export interface RegistrationView {
  policy: RegistrationPolicy;
  roles: RegistrationRole[];
  requestedRoles: Partial<Record<RegistrationRole, boolean>>;
  supportedRoles: RegistrationRole[];
  support: { email: string; phone: string };
  registerMessage: string;
  deploymentOpen: boolean;
  /**
   * What an installed app is told RIGHT NOW, computed by the same server
   * function the app's own request runs. Absent from servers older than it.
   */
  inApp?: {
    open: boolean;
    reason: 'closed' | 'deployment' | 'not-configured' | 'unknown-application' | null;
    roles: RegistrationRole[];
    studentApprovalRequired: boolean;
  };
}

export interface ConfigurationView {
  configuration: {
    classLevels: { key: string; label: string; aliases?: string[]; order?: number }[];
    subjects: string[] | { name: string }[];
    rooms: { name: string; capacity: number }[];
    usingDefaults: { classLevels: boolean; subjects: boolean; rooms: boolean };
  };
  policy: {
    exam: { markingScheme: { correct: number; incorrect: number; unattempted: number }; [k: string]: unknown };
    grading: { passPercentage?: number; [k: string]: unknown };
    [k: string]: unknown;
  };
}

export interface PlanView {
  status: string;
  writable: boolean;
  limits: Record<string, number>;
  modules: { key: string; name: string; tier: string; description: string; enabled: boolean }[];
  subscription: { plan: string | null; status: string | null; currentPeriodEnd: string | null; trialEndsAt: string | null } | null;
  usage: { tracked: boolean };
  managedBy: 'platform';
}

export interface AuditItem {
  id?: string;
  action: string;
  entity?: string;
  entityId?: string | null;
  details?: Record<string, unknown> | null;
  at: string;
  actor: { name?: string; email?: string; role?: string } | string | null;
}

export interface IssuedLink {
  link: string;
  token: string;
  expiresAt: string;
  delivery: 'manual';
}

const json = (body: unknown) => ({ body: JSON.stringify(body) });

export const orgAdmin = {
  capabilities: () => apiFetch('/org-admin/capabilities') as Promise<OrgCapabilities>,
  overview: () =>
    apiFetch('/org-admin/overview') as Promise<{
      organization: { id: string; name: string; slug: string; status: string; createdAt?: string };
      counts: { users: number; pendingRegistrations: number };
    }>,
  profile: () => apiFetch('/org-admin/profile') as Promise<OrgProfile>,
  saveProfile: (body: Partial<OrgProfile>) =>
    apiFetch('/org-admin/profile', { method: 'PUT', ...json(body) }) as Promise<OrgProfile>,
  branding: () => apiFetch('/org-admin/branding') as Promise<BrandingView>,
  saveBranding: (body: { branding: Record<string, string>; appExperience?: BrandingView['appExperience'] }) =>
    apiFetch('/org-admin/branding', { method: 'PUT', ...json(body) }) as Promise<BrandingView>,
  uploadBrandAsset: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiFetch('/org-admin/branding/asset', { method: 'POST', body: form }) as Promise<{ url: string }>;
  },
  registration: () => apiFetch('/org-admin/registration') as Promise<RegistrationView>,
  saveRegistration: (body: {
    policy: RegistrationPolicy;
    roles: Partial<Record<RegistrationRole, boolean>>;
    support: { email: string; phone: string };
    registerMessage: string;
  }) => apiFetch('/org-admin/registration', { method: 'PUT', ...json(body) }) as Promise<RegistrationView>,
  configuration: () => apiFetch('/org-admin/configuration') as Promise<ConfigurationView>,
  saveConfiguration: (body: {
    classLevels?: { key: string; label: string; aliases?: string[] }[];
    subjects?: { name: string }[];
    rooms?: { name: string; capacity: number }[];
  }) => apiFetch('/org-admin/configuration', { method: 'PUT', ...json(body) }) as Promise<{ applied: Record<string, number> }>,
  savePolicy: (body: Record<string, unknown>) =>
    apiFetch('/org-admin/policy', { method: 'PUT', ...json(body) }) as Promise<{ policy: ConfigurationView['policy'] }>,
  plan: () => apiFetch('/org-admin/plan') as Promise<PlanView>,
  audit: (source: 'tenant' | 'platform', skip = 0) =>
    apiFetch(`/org-admin/audit?source=${source}&skip=${skip}&limit=50`) as Promise<{ items: AuditItem[]; total?: number }>,
  invite: (body: { name: string; email: string; role: 'admin' | 'teacher' | 'student'; empCode?: string; classLevel?: string; batch?: string }) =>
    apiFetch('/org-admin/invitations', { method: 'POST', ...json(body) }) as Promise<{
      user: { id: string; name: string; email: string; role: string };
      invite: IssuedLink;
    }>,
  reinvite: (userId: string) =>
    apiFetch(`/org-admin/users/${encodeURIComponent(userId)}/invite`, { method: 'POST' }) as Promise<{ invite: IssuedLink }>,
  resetLink: (userId: string) =>
    apiFetch(`/org-admin/users/${encodeURIComponent(userId)}/reset-link`, { method: 'POST' }) as Promise<{ reset: IssuedLink }>,
  signOut: (userId: string) =>
    apiFetch(`/org-admin/users/${encodeURIComponent(userId)}/sign-out`, { method: 'POST' }) as Promise<{ message: string }>,
};

/** A link the server returned as a path becomes absolute on this origin. */
export function absoluteLink(link: string): string {
  if (/^https?:\/\//i.test(link)) return link;
  if (typeof window === 'undefined') return link;
  return `${window.location.origin}${link.startsWith('/') ? '' : '/'}${link}`;
}
