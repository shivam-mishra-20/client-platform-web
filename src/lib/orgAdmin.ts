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

export interface UsageRow {
  label: string;
  used: number | null;
  limit: number | null;
  enforced: boolean;
  metered: boolean;
  over: boolean;
}

export interface BillingSummary {
  platformOwned: boolean;
  managed: boolean;
  plan: { key: string | null; name: string | null; version: number | null } | null;
  status: string | null;
  billingInterval: string | null;
  trialEndsAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  graceEndsAt: string | null;
  cancelledAt?: string | null;
  /** The institute chose to stop when the current trial or paid period ends. */
  cancelAtPeriodEnd?: boolean;
  cancellationRequestedAt?: string | null;
  nextTransitionAt: string | null;
  payments: {
    id: string;
    reference: string;
    method: string;
    status: 'confirmed' | 'failed';
    amount: number;
    currency: string;
    receivedAt: string;
    periodStart: string | null;
    periodEnd: string | null;
    failureReason: string | null;
  }[];
}

export interface PlanView {
  status: string;
  writable: boolean;
  limits: Record<string, number>;
  modules: { key: string; name: string; tier: string; description: string; enabled: boolean }[];
  subscription: { plan: string | null; status: string | null; currentPeriodEnd: string | null; trialEndsAt: string | null } | null;
  /** The full view: plan and version, dates, grace end, payments. Absent from older servers. */
  billing?: BillingSummary;
  limitKeys?: Record<string, { label: string; unit: string; enforced: boolean }>;
  limitsEnforced?: boolean;
  usage: { tracked: boolean; resources?: Record<string, UsageRow> };
  managedBy: 'platform';
}

/** A plan an institute could move to — the public catalogue. */
export interface CataloguePlan {
  key: string;
  name: string;
  description: string | null;
  selfServe: boolean;
  customPricing: boolean;
  price: { monthly?: number; annual?: number; setupFee?: number; currency: string };
  trialDays: number;
  limits: Record<string, number>;
  modules: { key: string; name: string }[];
  current: boolean;
}

export interface OrgBillingDetails {
  name?: string;
  legalName?: string;
  address?: string;
  city?: string;
  pincode?: string;
  stateCode?: string;
  gstin?: string;
  email?: string;
  phone?: string;
}

export interface OrgInvoice {
  id: string;
  status: 'issued' | 'paid' | 'void';
  number?: string;
  periodStart?: string;
  periodEnd?: string;
  lines: { description: string; quantity: number; amountMinor: number }[];
  subtotalMinor: number;
  tax: { regime: 'none' | 'gst'; totalMinor: number };
  totalMinor: number;
  balanceMinor: number;
  overdue: boolean;
  taxInvoice: boolean;
  issuedAt?: string;
  dueAt?: string;
  paidAt?: string;
  voidReason?: string;
  paymentInstructions?: string;
}

export interface SubscriptionRequest {
  _id: string;
  kind: 'renewal' | 'upgrade' | 'downgrade' | 'cancellation';
  planKey?: string;
  billingInterval?: string;
  message?: string;
  status: 'open' | 'resolved' | 'declined';
  resolution?: string;
  resolvedAt?: string;
  createdAt: string;
}

/** An institute's own unpaid order: an invoice for a plan, applied when it is paid. */
export interface SelfServeOrder {
  id: string;
  status: 'draft' | 'issued';
  kind: 'new' | 'renewal' | 'upgrade' | 'downgrade' | null;
  planKey: string | null;
  billingInterval: string | null;
  number: string | null;
  totalMinor: number;
  periodStart: string | null;
  periodEnd: string | null;
  dueAt: string | null;
  overdue: boolean;
  paymentInstructions: string | null;
  /** The platform already switched the plan on; the invoice is still to be paid. */
  planApplied?: boolean;
  createdAt: string;
}

/** Online payment (Cashfree): whether it is on, and the institute's auto-pay mandate. */
export interface OnlineBilling {
  /** on: Pay now works. off: not enabled. unavailable: configured wrongly on the server. */
  payments: 'on' | 'off' | 'unavailable';
  autopay: {
    /** Offered at all (needs Cashfree Subscriptions on the platform's account). */
    enabled: boolean;
    environment: 'sandbox' | 'production';
    mandate: AutopayMandate | null;
  };
}

export interface AutopayMandate {
  id: string;
  subscriptionId: string;
  status: 'pending' | 'active' | 'paused' | 'on_hold' | 'cancelled' | 'expired' | 'failed';
  environment: 'sandbox' | 'production';
  method: string | null;
  reference: string | null;
  maxAmountMinor: number;
  billingInterval: string;
  authorizedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  charges: {
    paymentId: string;
    invoiceId: string;
    amountMinor: number;
    scheduledFor: string;
    status: 'pending' | 'success' | 'failed';
    failureReason: string | null;
    settledAt: string | null;
  }[];
}

export interface InvoiceCheckoutView {
  orderId: string;
  invoiceId: string;
  invoiceNumber: string | null;
  /** `review`: Cashfree took money that does not pay the invoice — the platform team checks it; do not pay again. */
  status: 'pending' | 'paid' | 'failed' | 'expired' | 'superseded' | 'review';
  amountMinor: number;
  /** Paid: what was actually paid — `amountMinor` less any Cashfree offer discount. */
  paidMinor: number | null;
  discountMinor: number;
  offer: string | null;
  paidAt: string | null;
  settled: boolean;
  reference: string | null;
  method: string | null;
  lastAttempt: { status: string; message?: string } | null;
  settleError: string | null;
}

export interface RefundRequestView {
  id: string;
  status: 'open' | 'refunding' | 'refunded' | 'declined' | 'failed';
  requestedMinor: number;
  approvedMinor: number | null;
  refundedMinor: number;
  reason: string;
  note: string | null;
  arn: string | null;
  createdAt: string;
  decidedAt: string | null;
  processedAt: string | null;
  paymentId: string | null;
}

/** One of the institute's payments, with what the refund policy gives on it now. */
export interface OrgPaymentRow {
  id: string;
  amountMinor: number;
  refundedMinor: number;
  method: string;
  provider: string;
  reference: string;
  receivedAt: string;
  periodStart: string | null;
  periodEnd: string | null;
  invoiceId: string | null;
  invoiceNumber: string | null;
  onlineRefund: boolean;
  canRequest: boolean;
  policy: { amountMinor: number; rule: string; explanation: string } | null;
  request: RefundRequestView | null;
}

/** What the institute can do about its subscription right now — decided by the server. */
export interface SelfServeState {
  platformOwned: boolean;
  managed: boolean;
  status: string | null;
  trialUsed: boolean;
  openOrder: SelfServeOrder | null;
  /** The platform declined the institute's last order, and why (hidden once a new order is placed). */
  lastDecline?: { at: string; reason: string | null; planKey: string | null } | null;
  autoInvoice: boolean;
  billingDetailsRequired: boolean;
  actions: {
    startTrial: boolean;
    switchTrialPlan: boolean;
    order: boolean;
    cancelAtPeriodEnd: boolean;
    cancelNow: boolean;
    resume: boolean;
    withdrawOrder: boolean;
  };
}

export interface OrgOverview {
  organization: { id: string; name: string; slug: string; status: string; createdAt?: string };
  counts: {
    users: number;
    pendingRegistrations: number;
    students?: number | null;
    teachers?: number | null;
    admins?: number | null;
    parents?: number | null;
    pendingParentLinks?: number | null;
    exams?: number | null;
  };
  setup?: {
    profile: { filled: number; total: number };
    branding: { logo: boolean; colors: boolean; appName: boolean };
    academic: { customized: boolean; classLevels: number; subjects: number; rooms: number } | null;
    registrationPolicy: RegistrationPolicy;
    lastAppBuild: { number: number | null; at: string | null } | null;
  };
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
  overview: () => apiFetch('/org-admin/overview') as Promise<OrgOverview>,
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
  // ── Subscription and billing ─────────────────────────────────────────────
  // What moves no money happens at once (a trial, a switch during the trial,
  // cancelling at period end). Buying is an ORDER — an invoice — and the plan
  // changes only when the platform confirms its payment. Nothing here records
  // a payment or marks an invoice paid. These stay open while the
  // subscription is read-only, because renewing is how an institute gets out
  // of that state.
  subscription: () => apiFetch('/org-admin/subscription') as Promise<SelfServeState>,
  startTrial: (planKey: string) =>
    apiFetch('/org-admin/subscription/trial', { method: 'POST', ...json({ planKey }) }) as Promise<{ subscription: BillingSummary }>,
  switchTrialPlan: (planKey: string) =>
    apiFetch('/org-admin/subscription/switch-plan', { method: 'POST', ...json({ planKey }) }) as Promise<{ subscription: BillingSummary }>,
  placeOrder: (body: { planKey: string; billingInterval: 'monthly' | 'annual' }) =>
    apiFetch('/org-admin/subscription/orders', { method: 'POST', ...json(body) }) as Promise<{
      order: SelfServeOrder;
      kind: SelfServeOrder['kind'];
      issued: boolean;
    }>,
  withdrawOrder: (id: string) =>
    apiFetch(`/org-admin/subscription/orders/${encodeURIComponent(id)}/withdraw`, { method: 'POST' }) as Promise<{ withdrawn: boolean }>,
  cancelSubscription: (reason?: string) =>
    apiFetch('/org-admin/subscription/cancel', { method: 'POST', ...json({ reason }) }) as Promise<{
      when: 'period-end' | 'now';
      endsAt?: string | null;
      subscription: BillingSummary;
    }>,
  resumeSubscription: () =>
    apiFetch('/org-admin/subscription/resume', { method: 'POST' }) as Promise<{ changed: boolean; subscription: BillingSummary }>,
  plans: () =>
    apiFetch('/org-admin/plans') as Promise<{
      plans: CataloguePlan[];
      current: { key: string | null; name: string | null; version: number | null } | null;
      limitKeys: Record<string, { label: string; unit: string; enforced: boolean }>;
    }>,
  billingDetails: () =>
    apiFetch('/org-admin/billing/details') as Promise<{ billing: OrgBillingDetails; stateCodes: Record<string, string> }>,
  saveBillingDetails: (body: OrgBillingDetails) =>
    apiFetch('/org-admin/billing/details', { method: 'PUT', ...json(body) }) as Promise<{ billing: OrgBillingDetails }>,
  invoices: () => apiFetch('/org-admin/billing/invoices') as Promise<{ invoices: OrgInvoice[] }>,
  /** Path of an invoice document, for authFetch (it needs the session). */
  invoiceDocumentPath: (id: string, format: 'html' | 'pdf') =>
    `/org-admin/billing/invoices/${encodeURIComponent(id)}/document?format=${format}`,
  requests: () => apiFetch('/org-admin/subscription/requests') as Promise<{ requests: SubscriptionRequest[] }>,
  // ── Online payment (Cashfree) ─────────────────────────────────────────────
  // Paid is decided by the server asking Cashfree; this only opens the
  // checkout with the session the server created, then asks it to look.
  online: () => apiFetch('/org-admin/billing/online') as Promise<OnlineBilling>,
  payInvoice: (id: string, returnUrl: string) =>
    apiFetch(`/org-admin/billing/invoices/${encodeURIComponent(id)}/checkout`, { method: 'POST', ...json({ returnUrl }) }) as Promise<
      | { alreadyPaid: true; checkout: InvoiceCheckoutView }
      | { alreadyPaid: false; orderId: string; paymentSessionId: string; environment: 'sandbox' | 'production'; checkout: InvoiceCheckoutView }
    >,
  confirmCheckout: (orderId: string) =>
    apiFetch(`/org-admin/billing/checkouts/${encodeURIComponent(orderId)}/confirm`, { method: 'POST' }) as Promise<{ checkout: InvoiceCheckoutView }>,
  startAutopay: (returnUrl: string) =>
    apiFetch('/org-admin/billing/autopay', { method: 'POST', ...json({ returnUrl }) }) as Promise<{
      subscriptionId: string;
      sessionId: string;
      environment: 'sandbox' | 'production';
      maxAmountMinor: number;
    }>,
  cancelAutopay: () => apiFetch('/org-admin/billing/autopay/cancel', { method: 'POST' }) as Promise<{ mandate: AutopayMandate }>,
  billingPayments: () => apiFetch('/org-admin/billing/payments') as Promise<{ payments: OrgPaymentRow[] }>,
  refundRequests: () => apiFetch('/org-admin/billing/refund-requests') as Promise<{ requests: RefundRequestView[] }>,
  requestRefund: (paymentId: string, reason: string) =>
    apiFetch('/org-admin/billing/refund-requests', { method: 'POST', ...json({ paymentId, reason }) }) as Promise<{ request: RefundRequestView; duplicate: boolean }>,
  createRequest: (body: { kind: SubscriptionRequest['kind']; planKey?: string; billingInterval?: string; message?: string }) =>
    apiFetch('/org-admin/subscription/requests', { method: 'POST', ...json(body) }) as Promise<{
      request: SubscriptionRequest;
      duplicate: boolean;
    }>,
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
