"use client";

/**
 * Subscription & billing — an institute's plan, what it includes, and the
 * money side: orders, invoices, payments and billing details.
 *
 * Everything comes from /api/org-admin, scoped by the server to the signed-in
 * administrator's own institute. What the institute may do right now (start a
 * trial, switch, order, cancel, keep) is the server's answer in
 * `/org-admin/subscription` `actions`; this screen offers exactly those.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Hourglass,
  Layers,
  Receipt,
  Sparkles,
  Wallet,
} from "lucide-react";
import { useTenant } from "@/lib/tenant/context";
import {
  orgAdmin,
  type CataloguePlan,
  type OnlineBilling,
  type OrgCapabilities,
  type PlanView,
  type SelfServeOrder,
  type SelfServeState,
  type UsageRow,
} from "@/lib/orgAdmin";
import {
  Badge,
  ConfirmDialog,
  Field,
  HelpTips,
  IconTile,
  Notice,
  Panel,
  PrimaryButton,
  QuietButton,
  SectionSkeleton,
  errorText,
  inputClass,
} from "@/components/admin/organization/ui";
import PlanCatalog from "./PlanCatalog";
import { BillingDetails, InvoiceActions, Invoices, Payments, Requests } from "./BillingRecords";
import { AutopayPanel, PayNowButton, RefundsPanel, usePaymentReturn } from "./OnlinePayments";
import { ORDER_KIND, STATUS, daysUntil, formatDate, limitText, paise, priceFor, rupees } from "./format";

const VIEWS = [
  { key: "overview", label: "Overview", icon: Layers },
  { key: "plans", label: "Plans & pricing", icon: Sparkles },
  { key: "invoices", label: "Invoices & payments", icon: Receipt },
  { key: "details", label: "Billing details", icon: Wallet },
] as const;
type View = (typeof VIEWS)[number]["key"];

const BASE = "/dashboard/admin/app-management/subscription";

export default function SubscriptionCenter() {
  const params = useSearchParams();
  const router = useRouter();
  const tenant = useTenant();
  const requested = params?.get("view") as View | null;
  const [view, setView] = useState<View>(VIEWS.some((v) => v.key === requested) ? (requested as View) : "overview");
  const [plan, setPlan] = useState<PlanView | null>(null);
  const [state, setState] = useState<SelfServeState | null>(null);
  const [catalogue, setCatalogue] = useState<{ plans: CataloguePlan[]; limitKeys: Record<string, { label: string; unit: string; enforced: boolean }> } | null>(null);
  const [caps, setCaps] = useState<OrgCapabilities | null>(null);
  // Online payment and auto-pay (Cashfree). Null when it could not be loaded:
  // the page then simply offers no online actions.
  const [online, setOnline] = useState<OnlineBilling | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [p, s, c, k, o] = await Promise.all([
        orgAdmin.plan(),
        orgAdmin.subscription(),
        orgAdmin.plans(),
        orgAdmin.capabilities(),
        orgAdmin.online().catch(() => null),
      ]);
      setPlan(p);
      setState(s);
      setCatalogue({ plans: c.plans, limitKeys: c.limitKeys });
      setCaps(k);
      setOnline(o);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const choose = (next: View) => {
    setView(next);
    router.replace(`${BASE}?view=${next}`, { scroll: false });
  };

  /** After any change: reload this screen and the session's entitlements (menus, read-only banner). */
  const changed = (message?: string) => {
    if (message) toast.success(message);
    setRefreshKey((k) => k + 1);
    void load();
    void tenant.refresh();
    choose("overview");
  };

  // Back from a bank redirect or Cashfree's auto-pay approval: confirm, then reload.
  const afterReturn = useCallback(() => {
    setRefreshKey((k) => k + 1);
    void load();
    void tenant.refresh();
  }, [load, tenant]);
  usePaymentReturn(afterReturn);

  const editable = Boolean(caps?.settings);
  const billing = plan?.billing;
  const currentPlan = catalogue?.plans.find((p) => p.current) ?? null;

  return (
    <div className="space-y-6">
      <nav className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm" aria-label="Subscription sections">
        {VIEWS.map((v) => {
          const Icon = v.icon;
          const active = view === v.key;
          return (
            <button
              key={v.key}
              type="button"
              onClick={() => choose(v.key)}
              aria-current={active ? "page" : undefined}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                active ? "bg-brand-soft text-brand-ink" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {v.label}
            </button>
          );
        })}
      </nav>

      {error ? (
        <Notice tone="error" title="Couldn't load your subscription">
          {error}{" "}
          <button type="button" className="font-medium underline" onClick={() => void load()}>
            Try again
          </button>
        </Notice>
      ) : null}

      {!plan || !state || !catalogue ? (
        error ? null : <SectionSkeleton rows={3} />
      ) : billing?.platformOwned || state.platformOwned ? (
        <Notice title="Nothing to manage here">
          Your institute is run by the platform itself, so it has every feature and is never billed.
        </Notice>
      ) : view === "overview" ? (
        <Overview
          plan={plan}
          state={state}
          currentPlan={currentPlan}
          catalogue={catalogue.plans}
          editable={editable}
          online={online}
          onChanged={changed}
          onChoosePlan={() => choose("plans")}
        />
      ) : view === "plans" ? (
        <PlanCatalog
          plans={catalogue.plans}
          limitKeys={catalogue.limitKeys}
          state={state}
          billing={billing}
          editable={editable}
          onChanged={changed}
          onOpenBillingDetails={() => choose("details")}
        />
      ) : view === "invoices" ? (
        <div className="space-y-6">
          <Invoices refreshKey={refreshKey} online={online} onPaid={changed} />
          <Payments payments={billing?.payments ?? []} />
          <RefundsPanel editable={editable} refreshKey={refreshKey} />
          <Requests refreshKey={refreshKey} />
        </div>
      ) : (
        <BillingDetails editable={editable} onSaved={() => void load()} />
      )}
    </div>
  );
}

/* ── Overview ──────────────────────────────────────────────────────────── */

function Overview({
  plan,
  state,
  currentPlan,
  catalogue,
  editable,
  online,
  onChanged,
  onChoosePlan,
}: {
  plan: PlanView;
  state: SelfServeState;
  currentPlan: CataloguePlan | null;
  catalogue: CataloguePlan[];
  editable: boolean;
  online: OnlineBilling | null;
  onChanged: (message?: string) => void;
  onChoosePlan: () => void;
}) {
  const b = plan.billing;
  const status = b?.status ?? null;
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const cancel = async () => {
    setBusy(true);
    try {
      const r = await orgAdmin.cancelSubscription(reason.trim() || undefined);
      setCancelling(false);
      setReason("");
      onChanged(
        r.when === "now"
          ? "Your subscription has been cancelled."
          : `Cancellation scheduled. Everything keeps working until ${formatDate(r.endsAt)}.`,
      );
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const resume = async () => {
    setBusy(true);
    try {
      await orgAdmin.resumeSubscription();
      onChanged("Your subscription will continue.");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const price = currentPlan ? priceFor(currentPlan.price, b?.billingInterval === "annual" ? "annual" : "monthly") : null;
  const endsAt = status === "trialing" ? b?.trialEndsAt : b?.periodEnd;
  // Features worth naming: what the plan switches on beyond the essentials
  // every institute has, and — as "more on other plans" — only what some plan
  // on offer actually sells, never a registry entry nobody can buy.
  const sold = new Set(catalogue.flatMap((p) => p.modules.map((m) => m.key)));
  const enabled = plan.modules.filter((m) => m.enabled && m.tier !== "core");
  const essentials = plan.modules.filter((m) => m.enabled && m.tier === "core").length;
  const missing = plan.modules.filter((m) => !m.enabled && m.tier !== "core" && sold.has(m.key));

  return (
    <div className="space-y-6">
      <StatusBanner plan={plan} state={state} onChoosePlan={onChoosePlan} />
      {state.lastDecline ? (
        <Notice tone="warn" title={`Your order${state.lastDecline.planKey ? ` for ${titleCase(state.lastDecline.planKey)}` : ""} was declined`}>
          {state.lastDecline.reason ? <>The platform team said: “{state.lastDecline.reason}”. </> : null}
          Your plan has not changed, and nothing is owed for it. You can place a new order from Plans &amp; pricing.
        </Notice>
      ) : null}

      {/* Current plan */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <span aria-hidden="true" className="bg-brand-gradient absolute inset-x-0 top-0 h-1" />
        <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-[1fr_auto]">
          <div className="flex items-start gap-4">
            <IconTile size={52}>
              <CreditCard className="h-6 w-6" />
            </IconTile>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Current plan</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                  {b?.plan?.name ?? (status ? "Custom arrangement" : "No plan yet")}
                </h2>
                {status ? <Badge tone={STATUS[status]?.tone ?? "slate"}>{STATUS[status]?.label ?? status}</Badge> : null}
                {b?.cancelAtPeriodEnd ? <Badge tone="red">Ends {formatDate(endsAt)}</Badge> : null}
              </div>
              <p className="mt-1 text-sm text-slate-500">
                {price !== null
                  ? `${rupees(price)} / ${b?.billingInterval === "annual" ? "year" : "month"}`
                  : status
                    ? "Billed as agreed with the platform team"
                    : "Start a free trial or choose a plan to unlock more features."}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-start gap-2 lg:justify-end">
            {editable ? (
              <>
                <PrimaryButton onClick={onChoosePlan}>
                  {status ? "Change plan" : state.actions.startTrial ? "Start free trial" : "Choose a plan"}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </PrimaryButton>
                {state.actions.resume ? (
                  <QuietButton tone="brand" onClick={() => void resume()} disabled={busy}>
                    Keep my subscription
                  </QuietButton>
                ) : null}
                {state.actions.cancelAtPeriodEnd || state.actions.cancelNow ? (
                  <QuietButton tone="danger" onClick={() => setCancelling(true)}>
                    Cancel subscription
                  </QuietButton>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
        {status ? (
          <dl className="grid grid-cols-1 gap-px border-t border-slate-100 bg-slate-100 sm:grid-cols-3">
            <DateCell
              icon={<CalendarClock className="h-4 w-4" />}
              label={status === "trialing" ? "Trial ends" : status === "past_due" ? "Grace period ends" : b?.cancelAtPeriodEnd ? "Ends on" : "Paid until"}
              value={formatDate(status === "trialing" ? b?.trialEndsAt : status === "past_due" ? b?.graceEndsAt : b?.periodEnd)}
              hint={(() => {
                const d = daysUntil(status === "trialing" ? b?.trialEndsAt : status === "past_due" ? b?.graceEndsAt : b?.periodEnd);
                return d === null ? undefined : d <= 0 ? "Today" : `${d} day${d === 1 ? "" : "s"} left`;
              })()}
            />
            <DateCell icon={<Hourglass className="h-4 w-4" />} label="Billing" value={b?.billingInterval === "annual" ? "Yearly" : b?.billingInterval ? "Monthly" : "—"} />
            <DateCell
              icon={<CheckCircle2 className="h-4 w-4" />}
              label="Access"
              value={plan.writable ? "Full access" : "Read-only"}
              hint={plan.writable ? undefined : "Renew to make changes again"}
            />
          </dl>
        ) : null}
      </section>

      {state.openOrder ? <OpenOrder order={state.openOrder} editable={editable} online={online} onChanged={onChanged} /> : null}

      <AutopayPanel online={online} editable={editable} onChanged={onChanged} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel
          title="Usage"
          description={
            plan.limitsEnforced
              ? "Against your plan's limits. At a limit, adding more is refused; nothing you already have is removed."
              : "Your plan's limits, for information. They are not enforced for your institute yet."
          }
        >
          <Usage rows={plan.usage.resources} />
        </Panel>
        <Panel
          title={`Included features (${enabled.length})`}
          description={
            `${essentials ? `Plus ${essentials} essentials every institute has (sign-in, users, roles, notifications…). ` : ""}` +
            (missing.length ? `${missing.length} more on other plans, shown dashed.` : "Nothing more on other plans.")
          }
          action={
            missing.length ? (
              <button type="button" onClick={onChoosePlan} className="link-brand text-sm font-medium">
                Compare plans
              </button>
            ) : null
          }
        >
          <ul className="flex flex-wrap gap-2">
            {enabled.map((m) => (
              <li key={m.key} title={m.description} className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-brand-ink">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {m.name}
              </li>
            ))}
            {missing.map((m) => (
              <li key={m.key} title={m.description} className="inline-flex items-center rounded-full border border-dashed border-slate-300 px-3 py-1 text-xs text-slate-500">
                {m.name}
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <HelpTips
        title="How billing works"
        points={[
          "A free trial switches a plan on at once, with no payment. It can be used once.",
          "Buying, renewing, upgrading or downgrading creates an invoice. Pay it online with Pay now (or by bank transfer); your plan changes when the payment is confirmed — never before.",
          "A week before your plan renews, its renewal invoice appears here. With auto-pay on, it is charged automatically a day or two before the renewal date.",
          "Paying early never loses days: the new period starts where your current trial or paid period ends.",
          "If a payment is late you keep full access for 7 days. After that the institute becomes read-only — everyone can still sign in, view and export, and you can still renew from this page.",
          "Cancelling stops at the end of what you have already paid for. You can keep the subscription any time before that date. Nothing is ever deleted.",
        ]}
      />

      <ConfirmDialog
        open={cancelling}
        tone="danger"
        title="Cancel your subscription?"
        confirmLabel={state.actions.cancelNow ? "Cancel now" : "Cancel at period end"}
        busy={busy}
        onConfirm={() => void cancel()}
        onClose={() => setCancelling(false)}
      >
        {state.actions.cancelNow ? (
          <p>
            Your payment is overdue, so cancelling takes effect <strong>now</strong>. Your institute becomes read-only: everyone can still sign
            in, view and export data, but nothing new can be added. Choose a plan any time to come back.
          </p>
        ) : (
          <p>
            Everything keeps working until <strong>{formatDate(endsAt)}</strong>. After that your institute becomes read-only — data is kept and
            can still be exported. You can keep the subscription any time before that date.
          </p>
        )}
        {state.openOrder ? <p className="mt-2">Your unpaid order will be withdrawn.</p> : null}
        <div className="mt-4">
          <Field label="Why are you cancelling?" optional>
            <textarea className={inputClass} rows={2} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        </div>
      </ConfirmDialog>
    </div>
  );
}

function DateCell({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: string; hint?: string }) {
  return (
    <div className="bg-white px-6 py-4">
      <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
        <span className="text-brand-ink">{icon}</span>
        {label}
      </dt>
      <dd className="mt-1 text-base font-semibold text-slate-900">{value}</dd>
      {hint ? <dd className="text-xs text-slate-500">{hint}</dd> : null}
    </div>
  );
}

function StatusBanner({ plan, state, onChoosePlan }: { plan: PlanView; state: SelfServeState; onChoosePlan: () => void }) {
  const b = plan.billing;
  const choose = (
    <button type="button" onClick={onChoosePlan} className="font-semibold underline underline-offset-2">
      Choose a plan
    </button>
  );
  if (!plan.writable) {
    return (
      <Notice tone="warn" title="Your institute is read-only">
        {b?.status === "suspended"
          ? "Your subscription is on hold. The platform team will contact you."
          : b?.status === "cancelled"
            ? "Your subscription has ended."
            : "Your trial or paid period has ended."}{" "}
        Everyone can still sign in, view and export data — nothing has been deleted. {b?.status === "suspended" ? null : <>{choose} to make changes again.</>}
      </Notice>
    );
  }
  if (b?.cancelAtPeriodEnd) {
    const end = b.status === "trialing" ? b.trialEndsAt : b.periodEnd;
    return (
      <Notice tone="warn" title={`Your subscription ends on ${formatDate(end)}`}>
        You chose to cancel. Everything keeps working until then. Changed your mind? Use “Keep my subscription” below.
      </Notice>
    );
  }
  if (b?.status === "trialing") {
    const d = daysUntil(b.trialEndsAt);
    if (d === null) return null;
    if (state.openOrder) {
      return (
        <Notice title={`Free trial: ${d <= 0 ? "ends today" : `${d} day${d === 1 ? "" : "s"} left`}`}>
          Your order is below. Pay it before {formatDate(b.trialEndsAt)} and you carry on without a break.
        </Notice>
      );
    }
    return (
      <Notice tone={d <= 3 ? "warn" : "info"} title={`Free trial: ${d <= 0 ? "ends today" : `${d} day${d === 1 ? "" : "s"} left`}`}>
        Your {b.plan?.name ?? ""} trial ends on {formatDate(b.trialEndsAt)}. Buy a plan before then to keep going without a break. {choose}
      </Notice>
    );
  }
  if (b?.status === "past_due") {
    return (
      <Notice tone="warn" title="Payment overdue">
        Everything keeps working until {formatDate(b.graceEndsAt)}. After that your institute becomes read-only until it is paid.{" "}
        {state.openOrder ? "Pay your open order below." : <>{choose} to renew.</>}
      </Notice>
    );
  }
  if (!b?.status) {
    return (
      <Notice title={state.actions.startTrial ? "Try it free" : "No plan yet"}>
        {state.actions.startTrial
          ? "Start a free trial of any self-serve plan — no payment needed — or buy one directly. "
          : "Choose a plan to unlock more features. "}
        {choose}
      </Notice>
    );
  }
  return null;
}

function OpenOrder({
  order,
  editable,
  online,
  onChanged,
}: {
  order: SelfServeOrder;
  editable: boolean;
  online: OnlineBilling | null;
  onChanged: (m?: string) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const withdraw = async () => {
    setBusy(true);
    try {
      await orgAdmin.withdrawOrder(order.id);
      setConfirming(false);
      onChanged("Order withdrawn.");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const planName = order.planKey ? titleCase(order.planKey) : "Plan";
  return (
    <section className="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-sm">
      <div className="flex flex-col gap-4 border-b border-amber-100 bg-amber-50/70 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <p className="font-semibold text-slate-900">
              {order.status === "issued" ? "Waiting for your payment" : "Order placed — invoice on its way"}
            </p>
            <p className="text-sm text-slate-600">
              {ORDER_KIND[order.kind ?? "new"] ?? "Order"}: {planName}, {order.billingInterval === "annual" ? "yearly" : "monthly"} · {paise(order.totalMinor)}
              {order.periodStart ? ` · ${formatDate(order.periodStart)} – ${formatDate(order.periodEnd)}` : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {order.status === "issued" ? <InvoiceActions inv={{ id: order.id, number: order.number }} /> : null}
          {editable && order.status === "issued" ? (
            <PayNowButton invoiceId={order.id} amountMinor={order.totalMinor} online={online} onPaid={(m) => onChanged(m)} size="sm" />
          ) : null}
          {editable ? (
            <QuietButton size="sm" onClick={() => setConfirming(true)}>
              Withdraw order
            </QuietButton>
          ) : null}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-6 px-6 py-5 md:grid-cols-2">
        {order.status === "issued" ? (
          <>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Invoice</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">{order.number}</p>
              <p className={`text-sm ${order.overdue ? "font-medium text-red-600" : "text-slate-600"}`}>
                {order.overdue ? "Overdue — " : "Due "}
                {formatDate(order.dueAt)}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">How to pay</p>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-700">
                {online?.payments === "on"
                  ? `Pay now online with UPI, a card or net banking${order.paymentInstructions ? ` — or: ${order.paymentInstructions}` : "."}`
                  : order.paymentInstructions || "Use the payment details on the invoice, quoting its number."}
              </p>
            </div>
          </>
        ) : (
          <p className="text-sm text-slate-600 md:col-span-2">
            The platform team is reviewing your order and will issue the invoice shortly — it will appear here and under Invoices &
            payments, with how to pay. Nothing changes until it is paid.
          </p>
        )}
      </div>
      <p className="border-t border-slate-100 px-6 py-3 text-xs text-slate-500">
        {order.planApplied
          ? "The platform team has already switched your new plan on. Please pay this invoice by its due date."
          : "Once the platform confirms your payment, your plan is updated automatically and you are notified."}
      </p>
      <ConfirmDialog
        open={confirming}
        tone="danger"
        title="Withdraw this order?"
        confirmLabel="Withdraw order"
        busy={busy}
        onConfirm={() => void withdraw()}
        onClose={() => setConfirming(false)}
      >
        {order.status === "issued"
          ? `Invoice ${order.number} will be cancelled and no longer needs paying. Don't withdraw it if you have already paid — contact the platform team instead.`
          : "Your order will be removed before an invoice is sent."}
      </ConfirmDialog>
    </section>
  );
}

function Usage({ rows }: { rows?: Record<string, UsageRow> }) {
  const entries = useMemo(() => Object.entries(rows ?? {}).filter(([, u]) => u.limit !== null || u.used !== null), [rows]);
  if (!entries.length) return <p className="text-sm text-slate-500">No limits on your plan.</p>;
  return (
    <ul className="space-y-4">
      {entries.map(([key, u]) => {
        const pct = u.used !== null && u.limit !== null && u.limit > 0 ? Math.min(100, (u.used / u.limit) * 100) : u.over ? 100 : 0;
        const bar = u.over ? "bg-red-500" : pct >= 85 ? "bg-amber-500" : "";
        return (
          <li key={key}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-slate-700">
                {u.label}
                {u.over ? <span className="ml-2 text-xs font-medium text-red-600">Over your limit</span> : null}
                {!u.metered ? <span className="ml-2 text-xs text-slate-400">not measured</span> : null}
              </span>
              {u.limit === 0 && !u.used ? (
                <span className="text-xs text-slate-400">Not in your plan</span>
              ) : (
                <span className="font-semibold tabular-nums text-slate-900">
                  {u.used === null ? "—" : u.used.toLocaleString("en-IN")}
                  <span className="font-normal text-slate-500"> / {u.limit === null ? "no limit" : limitText(u.limit)}</span>
                </span>
              )}
            </div>
            {u.metered && u.limit !== null && u.limit > 0 ? (
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={u.label}>
                <div className={`h-full rounded-full ${bar}`} style={{ width: `${pct}%`, ...(bar ? {} : { background: "var(--brand-primary)" }) }} />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

const titleCase = (key: string) => key.charAt(0).toUpperCase() + key.slice(1);
