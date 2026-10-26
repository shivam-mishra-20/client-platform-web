"use client";

/**
 * The plans an institute can choose, side by side, and what choosing one does.
 *
 *   free trial         once, on a self-serve plan, when there is no subscription — instant
 *   switch trial plan  during a trial — instant, no charge, same end date
 *   buy / upgrade /    an ORDER: an invoice for the plan; the plan changes when the
 *   downgrade / renew  platform confirms the payment
 *   talk to us         custom-priced plans (Enterprise): a message to the platform team
 *
 * Which of these is offered comes from the server (`/org-admin/subscription`
 * actions); this screen only explains them.
 */

import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Minus, Sparkles } from "lucide-react";
import { orgAdmin, type BillingSummary, type CataloguePlan, type SelfServeState } from "@/lib/orgAdmin";
import { Badge, ConfirmDialog, Field, Notice, Panel, PrimaryButton, QuietButton, errorText, inputClass } from "@/components/admin/organization/ui";
import { formatDate, limitText, priceFor, rupees } from "./format";

type Interval = "monthly" | "annual";

type Pending =
  | { kind: "trial"; plan: CataloguePlan }
  | { kind: "switch"; plan: CataloguePlan }
  | { kind: "order"; plan: CataloguePlan; interval: Interval; order: "new" | "renewal" | "upgrade" | "downgrade" }
  | { kind: "contact"; plan: CataloguePlan };

export default function PlanCatalog({
  plans,
  limitKeys,
  state,
  billing,
  editable,
  onChanged,
  onOpenBillingDetails,
}: {
  plans: CataloguePlan[];
  limitKeys: Record<string, { label: string; unit: string; enforced: boolean }>;
  state: SelfServeState;
  billing: BillingSummary | undefined;
  editable: boolean;
  onChanged: (message?: string) => void;
  onOpenBillingDetails: () => void;
}) {
  const annualOffered = plans.some((p) => priceFor(p.price, "annual") !== null);
  const [interval, setBillingInterval] = useState<Interval>("monthly");
  const [pending, setPending] = useState<Pending | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const current = plans.find((p) => p.current) ?? null;
  const status = state.status;
  const blockedByOrder = Boolean(state.openOrder);

  // The same rule the server applies (selfServe.ts orderKind): an institute
  // that has never paid is buying its first subscription, whatever it trials.
  const paidBefore = (billing?.payments ?? []).some((p) => p.status === "confirmed");
  const orderKind = (p: CataloguePlan): "new" | "renewal" | "upgrade" | "downgrade" => {
    if (!status || !current || !paidBefore) return "new";
    if (p.current) return "renewal";
    return (p.price.monthly ?? 0) >= (current.price.monthly ?? 0) ? "upgrade" : "downgrade";
  };

  const run = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      if (pending.kind === "trial") {
        await orgAdmin.startTrial(pending.plan.key);
        onChanged(`Your ${pending.plan.name} trial has started.`);
      } else if (pending.kind === "switch") {
        await orgAdmin.switchTrialPlan(pending.plan.key);
        onChanged(`Your trial is now on ${pending.plan.name}.`);
      } else if (pending.kind === "order") {
        const r = await orgAdmin.placeOrder({ planKey: pending.plan.key, billingInterval: pending.interval });
        onChanged(
          r.issued
            ? `Order placed. Invoice ${r.order.number ?? ""} is ready — pay it to activate ${pending.plan.name}.`
            : `Order placed. The platform team will send your invoice for ${pending.plan.name} shortly.`,
        );
      } else {
        await orgAdmin.createRequest({ kind: "upgrade", planKey: pending.plan.key, message: message.trim() || undefined });
        onChanged(`Message sent. The platform team will contact you about ${pending.plan.name}.`);
      }
      setPending(null);
      setMessage("");
    } catch (e) {
      const data = (e as { data?: { code?: string } })?.data;
      if (data?.code === "BILLING_DETAILS_REQUIRED") {
        setPending(null);
        toast.error(errorText(e));
        onOpenBillingDetails();
      } else {
        toast.error(errorText(e));
      }
    } finally {
      setBusy(false);
    }
  };

  // Every limit and module any plan has, so the comparison is complete.
  const limitRows = useMemo(() => {
    const keys = new Set<string>();
    plans.forEach((p) => Object.keys(p.limits ?? {}).forEach((k) => keys.add(k)));
    const rank = (k: string) => (LIMIT_ORDER.includes(k) ? LIMIT_ORDER.indexOf(k) : LIMIT_ORDER.length);
    return [...keys].sort((a, b) => rank(a) - rank(b));
  }, [plans]);
  const moduleRows = useMemo(() => {
    const seen = new Map<string, string>();
    plans.forEach((p) => p.modules.forEach((m) => seen.set(m.key, m.name)));
    return [...seen.entries()];
  }, [plans]);

  if (!plans.length) {
    return (
      <Panel title="Plans">
        <p className="text-sm text-slate-500">No plans are on offer right now. Contact the platform team.</p>
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-600">
          {state.actions.startTrial
            ? "Try any self-serve plan free first — no payment needed to start."
            : status === "trialing"
              ? "You're on a free trial. Switch plans freely until it ends, or buy now to keep going without a break."
              : "Choose a plan. Prices are per institute and exclude GST where it applies."}
        </p>
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-sm" role="radiogroup" aria-label="Billing period">
          {(["monthly", "annual"] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={interval === v}
              disabled={v === "annual" && !annualOffered}
              onClick={() => setBillingInterval(v)}
              title={v === "annual" && !annualOffered ? "Yearly billing isn't offered yet" : undefined}
              className={`rounded-lg px-3 py-1.5 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                interval === v ? "btn-brand shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {v === "monthly" ? "Monthly" : "Yearly"}
            </button>
          ))}
        </div>
      </div>

      {blockedByOrder ? (
        <Notice tone="info">You have an order waiting for payment. Pay it or withdraw it (on the Overview) before choosing another plan.</Notice>
      ) : null}
      {!editable ? <Notice>Your role can see plans but not change them. Ask an administrator who manages settings.</Notice> : null}

      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {plans.map((p) => {
          const price = priceFor(p.price, interval);
          const canTrial = state.actions.startTrial && p.selfServe && p.trialDays > 0;
          const canSwitch = state.actions.switchTrialPlan && p.selfServe && !p.current;
          const canOrder = state.actions.order && !p.customPricing && price !== null;
          const kind = orderKind(p);
          const highlight = p.current;
          return (
            <li
              key={p.key}
              className={`relative flex flex-col overflow-hidden rounded-2xl border bg-white p-5 shadow-sm transition-shadow hover:shadow-md ${
                highlight ? "border-brand-soft ring-2 ring-[var(--brand-primary)]" : "border-slate-200"
              }`}
            >
              {highlight ? <span aria-hidden="true" className="bg-brand-gradient absolute inset-x-0 top-0 h-1" /> : null}
              <div className="flex items-start justify-between gap-2">
                <p className="text-lg font-semibold text-slate-900">{p.name}</p>
                {p.current ? <Badge tone="brand">Your plan</Badge> : canTrial ? <Badge tone="sky">{p.trialDays}-day free trial</Badge> : null}
              </div>
              {p.description ? <p className="mt-1 text-sm text-slate-500">{p.description}</p> : null}
              <p className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
                {p.customPricing ? (
                  <span className="text-2xl">Custom</span>
                ) : price !== null ? (
                  <>
                    {rupees(price)}
                    <span className="ml-1 text-sm font-normal text-slate-500">/ {interval === "annual" ? "year" : "month"}</span>
                  </>
                ) : (
                  <span className="text-base font-medium text-slate-400">Not offered {interval === "annual" ? "yearly" : "monthly"}</span>
                )}
              </p>
              {p.price.setupFee ? <p className="mt-1 text-xs text-slate-500">+ {rupees(p.price.setupFee)} one-time setup on your first payment</p> : null}

              <ul className="mt-4 space-y-2 text-sm text-slate-700">
                {orderedLimits(p.limits).map(([k, v]) => {
                  const line = limitLine(k, v, limitKeys[k]?.label);
                  return v === 0 ? (
                    <li key={k} className="flex items-start gap-2 text-slate-400">
                      <Minus className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{line.rest}</span>
                    </li>
                  ) : (
                    <li key={k} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
                      <span>
                        <strong className="font-semibold">{line.lead}</strong> {line.rest}
                      </span>
                    </li>
                  );
                })}
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold">{p.modules.length}</strong> features, plus the essentials
                  </span>
                </li>
              </ul>

              <div className="mt-auto space-y-2 pt-5">
                {!editable ? null : p.customPricing ? (
                  p.current ? null : (
                    <QuietButton tone="brand" onClick={() => setPending({ kind: "contact", plan: p })}>
                      Talk to us
                    </QuietButton>
                  )
                ) : blockedByOrder ? (
                  <p className="text-xs text-slate-500">Order in progress</p>
                ) : canTrial ? (
                  <>
                    <div className="grid">
                      <PrimaryButton onClick={() => setPending({ kind: "trial", plan: p })}>
                        <Sparkles className="h-4 w-4" aria-hidden="true" /> Start free trial
                      </PrimaryButton>
                    </div>
                    {canOrder ? (
                      <button type="button" className="link-brand w-full text-center text-xs font-medium" onClick={() => setPending({ kind: "order", plan: p, interval, order: kind })}>
                        or buy now
                      </button>
                    ) : null}
                  </>
                ) : canSwitch ? (
                  <>
                    <div className="grid">
                      <PrimaryButton onClick={() => setPending({ kind: "switch", plan: p })}>Switch trial to {p.name}</PrimaryButton>
                    </div>
                    {canOrder ? (
                      <button type="button" className="link-brand w-full text-center text-xs font-medium" onClick={() => setPending({ kind: "order", plan: p, interval, order: kind })}>
                        or buy now
                      </button>
                    ) : null}
                  </>
                ) : canOrder ? (
                  <div className="grid">
                    {p.current ? (
                      <QuietButton tone="brand" onClick={() => setPending({ kind: "order", plan: p, interval, order: kind })}>
                        {status === "trialing" ? "Buy now" : "Renew"}
                      </QuietButton>
                    ) : (
                      <PrimaryButton onClick={() => setPending({ kind: "order", plan: p, interval, order: kind })}>
                        {kind === "upgrade" ? `Upgrade to ${p.name}` : kind === "downgrade" ? `Switch to ${p.name}` : `Choose ${p.name}`}
                      </PrimaryButton>
                    )}
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      <Panel title="Compare plans" description="What each plan includes. Everything in a smaller plan is in the bigger ones.">
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="px-5 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500">Feature</th>
                {plans.map((p) => (
                  <th key={p.key} className={`px-3 py-3 text-center font-semibold text-slate-900 ${p.current ? "bg-brand-tint" : ""}`}>
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {limitRows.map((k) => (
                <tr key={k}>
                  <td className="px-5 py-2.5 text-slate-700">{limitKeys[k]?.label ?? k}</td>
                  {plans.map((p) => (
                    <td key={p.key} className={`px-3 py-2.5 text-center tabular-nums text-slate-900 ${p.current ? "bg-brand-tint" : ""}`}>
                      {p.limits?.[k] !== undefined ? limitText(p.limits[k]) : p.customPricing ? "Agreed" : "—"}
                    </td>
                  ))}
                </tr>
              ))}
              {moduleRows.map(([key, name]) => (
                <tr key={key}>
                  <td className="px-5 py-2.5 text-slate-700">{name}</td>
                  {plans.map((p) => {
                    const has = p.modules.some((m) => m.key === key);
                    return (
                      <td key={p.key} className={`px-3 py-2.5 text-center ${p.current ? "bg-brand-tint" : ""}`}>
                        {has ? (
                          <Check className="mx-auto h-4 w-4 text-brand-ink" aria-label="Included" />
                        ) : (
                          <Minus className="mx-auto h-4 w-4 text-slate-300" aria-label="Not included" />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* ── Confirmations: say exactly what will happen before it does ── */}
      <ConfirmDialog
        open={pending?.kind === "trial"}
        title={pending ? `Start a free trial of ${pending.plan.name}?` : ""}
        confirmLabel="Start free trial"
        busy={busy}
        onConfirm={() => void run()}
        onClose={() => setPending(null)}
      >
        {pending?.kind === "trial" ? (
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Every {pending.plan.name} feature is switched on right away, for {pending.plan.trialDays} days.</li>
            <li>No payment or card is needed, and nothing is charged automatically.</li>
            <li>You can switch to another plan any time during the trial.</li>
            <li>Before it ends, buy a plan to keep going. If you don&apos;t, you get 7 days of grace, then your institute becomes read-only — nothing is deleted.</li>
            <li>The free trial can be used once.</li>
          </ul>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={pending?.kind === "switch"}
        title={pending ? `Switch your trial to ${pending.plan.name}?` : ""}
        confirmLabel={`Switch to ${pending?.plan.name ?? ""}`}
        busy={busy}
        onConfirm={() => void run()}
        onClose={() => setPending(null)}
      >
        <p>
          Your institute moves to {pending?.plan.name} straight away, at no charge. Your trial still ends on{" "}
          <strong>{formatDate(billing?.trialEndsAt)}</strong>.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={pending?.kind === "order"}
        title={pending?.kind === "order" ? orderTitle(pending.order, pending.plan.name) : ""}
        confirmLabel="Place order"
        busy={busy}
        onConfirm={() => void run()}
        onClose={() => setPending(null)}
      >
        {pending?.kind === "order" ? (
          <OrderSummary
            plan={pending.plan}
            interval={pending.interval}
            order={pending.order}
            billing={billing}
            autoInvoice={state.autoInvoice}
            gst={state.billingDetailsRequired}
            onOpenBillingDetails={() => {
              setPending(null);
              onOpenBillingDetails();
            }}
          />
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={pending?.kind === "contact"}
        title={pending ? `Ask about ${pending.plan.name}` : ""}
        confirmLabel="Send to the platform team"
        busy={busy}
        onConfirm={() => void run()}
        onClose={() => setPending(null)}
      >
        <p>{pending?.plan.name} is priced for each institute. Tell the platform team what you need and they will send you a quote.</p>
        <div className="mt-3">
          <Field label="Message" optional>
            <textarea
              className={inputClass}
              rows={3}
              maxLength={1000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="e.g. about 2,000 students across 3 branches"
            />
          </Field>
        </div>
      </ConfirmDialog>
    </div>
  );
}

function orderTitle(order: string, name: string) {
  if (order === "upgrade") return `Upgrade to ${name}`;
  if (order === "downgrade") return `Switch to ${name}`;
  if (order === "renewal") return `Renew ${name}`;
  return `Buy ${name}`;
}

function OrderSummary({
  plan,
  interval,
  order,
  billing,
  autoInvoice,
  gst,
  onOpenBillingDetails,
}: {
  plan: CataloguePlan;
  interval: Interval;
  order: "new" | "renewal" | "upgrade" | "downgrade";
  billing: BillingSummary | undefined;
  autoInvoice: boolean;
  gst: boolean;
  onOpenBillingDetails: () => void;
}) {
  const price = priceFor(plan.price, interval);
  const setup = order === "new" && plan.price.setupFee ? plan.price.setupFee : 0;
  const starts =
    billing?.status === "trialing" && billing.trialEndsAt && new Date(billing.trialEndsAt) > new Date()
      ? `when your trial ends on ${formatDate(billing.trialEndsAt)}`
      : billing?.status === "active" && billing.periodEnd && new Date(billing.periodEnd) > new Date()
        ? `when your current period ends on ${formatDate(billing.periodEnd)}`
        : "when your payment is confirmed";
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-medium text-slate-900">
            {plan.name} · {interval === "annual" ? "yearly" : "monthly"}
          </span>
          <span className="text-lg font-semibold tabular-nums text-slate-900">{rupees(price)}</span>
        </div>
        {setup ? (
          <div className="mt-1 flex items-baseline justify-between gap-3 text-slate-600">
            <span>One-time setup</span>
            <span className="tabular-nums">{rupees(setup)}</span>
          </div>
        ) : null}
        <p className="mt-2 text-xs text-slate-500">{gst ? "GST is added on the invoice." : "Taxes, if any, are shown on the invoice."} The new billing period starts {starts}.</p>
      </div>
      <ol className="space-y-2">
        {[
          autoInvoice ? "Your invoice is created right away, with how to pay." : "The platform team reviews your order and sends the invoice — usually within a working day.",
          "Pay it by bank transfer or UPI, quoting the invoice number.",
          order === "upgrade"
            ? `As soon as the payment is confirmed, ${plan.name} is switched on.`
            : order === "downgrade"
              ? `When the payment is confirmed, you move to ${plan.name}. Nothing is deleted; if you're above its limits you can't add more until you're under them.`
              : `When the payment is confirmed, ${plan.name} is active for the period.`,
        ].map((step, i) => (
          <li key={i} className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand-ink">{i + 1}</span>
            <span className="pt-0.5">{step}</span>
          </li>
        ))}
      </ol>
      <p className="text-xs text-slate-500">Nothing changes until the payment is confirmed. You can withdraw the order any time before you pay.</p>
      {gst ? (
        <p className="text-xs text-slate-500">
          GST invoices need your billing state —{" "}
          <button type="button" className="link-brand font-medium" onClick={onOpenBillingDetails}>
            check your billing details
          </button>
          .
        </p>
      ) : null}
    </div>
  );
}

/** Limits in the order people compare plans by. */
const LIMIT_ORDER = ["students", "teachers", "admins", "aiGenerationsMonthly", "appBuildsMonthly", "storageGb", "examsMonthly"];
function orderedLimits(limits: Record<string, number> | undefined): [string, number][] {
  const rank = (k: string) => (LIMIT_ORDER.includes(k) ? LIMIT_ORDER.indexOf(k) : LIMIT_ORDER.length);
  return Object.entries(limits ?? {}).sort(([a], [b]) => rank(a) - rank(b));
}

/** "500 active students", "Unlimited teachers", "1 app build a month", "No AI generation". */
function limitLine(key: string, v: number, label?: string): { lead: string; rest: string } {
  const n = v < 0 ? "Unlimited" : v.toLocaleString("en-IN");
  const one = v === 1;
  switch (key) {
    case "students":
      return { lead: n, rest: one ? "active student" : "active students" };
    case "teachers":
      return { lead: n, rest: one ? "teacher" : "teachers" };
    case "admins":
      return { lead: n, rest: one ? "administrator" : "administrators" };
    case "aiGenerationsMonthly":
      return v === 0 ? { lead: "", rest: "No AI generation" } : { lead: n, rest: one ? "AI generation a month" : "AI generations a month" };
    case "appBuildsMonthly":
      return v === 0 ? { lead: "", rest: "No app builds" } : { lead: n, rest: one ? "app build a month" : "app builds a month" };
    default:
      return v === 0 ? { lead: "", rest: `No ${label ?? key}` } : { lead: n, rest: label ?? key };
  }
}
