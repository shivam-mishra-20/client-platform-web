"use client";

/**
 * Paying online, auto-pay and refunds — the institute's side of the Cashfree
 * integration (central-be core/billing/invoiceCheckout, autopay, refundRequests).
 *
 * Nothing here decides money. "Pay now" opens Cashfree's checkout with a
 * session the server created and then asks the server to look; the server
 * asks Cashfree and settles the invoice. Auto-pay opens Cashfree's mandate
 * approval; Cashfree comes back through the server, which checks the mandate.
 * A refund is a REQUEST — the platform team decides, by the refund policy.
 */

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { BadgeCheck, Repeat, RotateCcw } from "lucide-react";
import { loadCashfree, returnUrlWithOrder } from "@/lib/cashfree";
import { orgAdmin, type AutopayMandate, type OnlineBilling, type OrgPaymentRow, type RefundRequestView } from "@/lib/orgAdmin";
import { Badge, ConfirmDialog, Field, Notice, Panel, PrimaryButton, QuietButton, errorText, inputClass } from "@/components/admin/organization/ui";
import { formatDate, paise } from "./format";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const REVIEW_MESSAGE =
  "We received a payment for this invoice, but it needs a check by the platform team before it counts. Please do not pay again — they will be in touch.";

/** "Payment received — …", with what a Cashfree offer took off, if anything. */
function paidMessage(c: { settled: boolean; discountMinor: number; offer: string | null; paidMinor: number | null }) {
  const offer = c.discountMinor > 0 ? ` You paid ${paise(c.paidMinor ?? 0)}, with ${paise(c.discountMinor)} off${c.offer ? ` (offer ${c.offer})` : ""}.` : "";
  return (c.settled ? "Payment received — your subscription is updated." : "Payment received. It is being applied to your subscription.") + offer;
}

/** Ask the server about an order a few times while a bank is still deciding. */
export async function confirmPaid(orderId: string, attempts = 6) {
  let last = (await orgAdmin.confirmCheckout(orderId)).checkout;
  for (let i = 1; i < attempts && last.status === "pending"; i++) {
    await wait(2500);
    last = (await orgAdmin.confirmCheckout(orderId)).checkout;
  }
  return last;
}

/** Pay one invoice through Cashfree. Renders nothing when online payment is off. */
export function PayNowButton({
  invoiceId,
  amountMinor,
  online,
  onPaid,
  size = "md",
}: {
  invoiceId: string;
  amountMinor: number;
  online: OnlineBilling | null;
  onPaid: (message: string) => void;
  size?: "sm" | "md";
}) {
  const [busy, setBusy] = useState<"" | "opening" | "paying" | "confirming">("");
  if (online?.payments !== "on") return null;

  const pay = async () => {
    setBusy("opening");
    try {
      const res = await orgAdmin.payInvoice(invoiceId, returnUrlWithOrder());
      if (res.alreadyPaid) {
        onPaid("This invoice is already paid.");
        return;
      }
      setBusy("paying");
      const cashfree = await loadCashfree(res.environment);
      const result = await cashfree.checkout({ paymentSessionId: res.paymentSessionId, redirectTarget: "_modal" });
      // Some methods leave for the bank's page; the return URL confirms those.
      if (result?.redirect) return;
      setBusy("confirming");
      const final = await confirmPaid(res.orderId, result?.error ? 1 : 6);
      if (final.status === "paid") {
        onPaid(paidMessage(final));
      } else if (final.status === "review") {
        toast.error(REVIEW_MESSAGE, { duration: 15000 });
      } else if (result?.error) {
        toast.error(`The payment was not completed${result.error.message ? `: ${result.error.message}` : ""}. You can try again.`);
      } else {
        toast.message("We have not had confirmation of your payment yet. If money left your account it is safe — refresh this page in a minute.");
      }
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy("");
    }
  };

  return (
    <PrimaryButton
      size={size}
      onClick={() => void pay()}
      busy={Boolean(busy)}
      busyLabel={busy === "opening" ? "Opening…" : busy === "paying" ? "Waiting for payment…" : "Confirming…"}
    >
      Pay {paise(amountMinor)} now
    </PrimaryButton>
  );
}

/**
 * Back from a bank redirect (`?payment=<order>`) or Cashfree's auto-pay return
 * (`?autopay=<status>`): confirm with the server, say what happened, tidy the URL.
 */
export function usePaymentReturn(onDone: () => void) {
  useEffect(() => {
    const url = new URL(window.location.href);
    const orderId = url.searchParams.get("payment");
    const autopay = url.searchParams.get("autopay");
    if (!orderId && !autopay) return;
    url.searchParams.delete("payment");
    url.searchParams.delete("autopay");
    window.history.replaceState(null, "", url.toString());
    if (autopay) {
      if (autopay === "active") toast.success("Auto-pay is on. Renewals will be charged automatically.");
      else if (autopay === "pending") toast.message("Your bank is confirming the auto-pay mandate. This can take up to two working days for bank mandates.");
      else toast.error("Auto-pay was not set up. You can try again, or keep paying online.");
      onDone();
      return;
    }
    if (orderId) {
      confirmPaid(orderId)
        .then((c) => {
          if (c.status === "paid") toast.success(paidMessage(c));
          else if (c.status === "review") toast.error(REVIEW_MESSAGE, { duration: 15000 });
          else toast.message("We have not had confirmation of that payment yet. Refresh in a minute.");
        })
        .catch((e) => toast.error(errorText(e)))
        .finally(onDone);
    }
  }, [onDone]);
}

/* ── Auto-pay ──────────────────────────────────────────────────────────── */

const METHOD: Record<string, string> = { upi: "UPI Autopay", card: "Card", bank_transfer: "Bank mandate (eNACH)", other: "Mandate" };
const MANDATE_STATUS: Record<AutopayMandate["status"], { label: string; tone: "green" | "amber" | "red" | "slate" | "sky" }> = {
  pending: { label: "Waiting for your bank", tone: "sky" },
  active: { label: "On", tone: "green" },
  paused: { label: "Paused", tone: "amber" },
  on_hold: { label: "On hold", tone: "amber" },
  cancelled: { label: "Off", tone: "slate" },
  expired: { label: "Not completed", tone: "slate" },
  failed: { label: "Could not start", tone: "red" },
};

export function AutopayPanel({
  online,
  editable,
  onChanged,
}: {
  online: OnlineBilling | null;
  editable: boolean;
  onChanged: (message?: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  if (!online || online.payments !== "on" || !online.autopay.enabled) return null;
  const m = online.autopay.mandate;
  const live = m && ["pending", "active", "paused", "on_hold"].includes(m.status);

  const start = async () => {
    setBusy(true);
    try {
      const res = await orgAdmin.startAutopay(window.location.href.split("?")[0]);
      const cashfree = await loadCashfree(res.environment);
      // A full-page hand-over: Cashfree comes back through the server, which
      // checks the mandate and brings the browser back here with ?autopay=…
      const result = await cashfree.subscriptionsCheckout({ subsSessionId: res.sessionId, redirectTarget: "_self" });
      if (result?.error) toast.error(result.error.message || "Auto-pay could not be opened.");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    try {
      await orgAdmin.cancelAutopay();
      setConfirmOff(false);
      onChanged("Auto-pay is off. Pay each renewal from this page.");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title="Auto-pay"
      description="Authorise once with UPI Autopay, a bank mandate (eNACH) or a card. Each renewal is then charged automatically for its invoice amount — you get a notice before every debit, and can turn it off any time."
      action={live && m ? <Badge tone={MANDATE_STATUS[m.status].tone}>{MANDATE_STATUS[m.status].label}</Badge> : null}
    >
      {live && m ? (
        <div className="space-y-4">
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs uppercase tracking-wide text-slate-500">Method</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{m.method ? METHOD[m.method] ?? m.method : "—"}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-slate-500">Up to, per renewal</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{paise(m.maxAmountMinor)}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-slate-500">Since</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{formatDate(m.authorizedAt ?? m.createdAt)}</dd>
            </div>
          </dl>
          {m.status === "pending" ? (
            <Notice>Your bank is confirming the mandate. UPI and cards are usually instant; a bank mandate can take one or two working days. You can pay online meanwhile.</Notice>
          ) : null}
          {m.status === "paused" || m.status === "on_hold" ? (
            <Notice tone="warn">Auto-pay is {m.status === "paused" ? "paused" : "on hold after a failed debit"}. Pay renewals online until it is active again, or set it up afresh.</Notice>
          ) : null}
          {m.charges.length ? (
            <ul className="divide-y divide-slate-100 text-sm">
              {m.charges.slice(0, 4).map((c) => (
                <li key={c.paymentId} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-slate-700">
                    {paise(c.amountMinor)} · {c.status === "pending" ? `to be debited ${formatDate(c.scheduledFor)}` : formatDate(c.scheduledFor)}
                    {c.failureReason ? <span className="ml-1 text-xs text-red-600">{c.failureReason}</span> : null}
                  </span>
                  <Badge tone={c.status === "success" ? "green" : c.status === "failed" ? "red" : "amber"}>
                    {c.status === "success" ? "Paid" : c.status === "failed" ? "Failed" : "Scheduled"}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : null}
          {editable ? (
            <QuietButton tone="danger" onClick={() => setConfirmOff(true)} disabled={busy}>
              Turn off auto-pay
            </QuietButton>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-600">
            <Repeat className="mr-1.5 inline h-4 w-4 text-slate-400" aria-hidden="true" />
            Off. Your renewal invoice appears here a week before your plan renews, to pay online.
            {m?.status === "cancelled" && m.cancelReason ? <span className="block text-xs text-slate-500">Last turned off: {m.cancelReason}.</span> : null}
          </p>
          {editable ? (
            <PrimaryButton onClick={() => void start()} busy={busy} busyLabel="Opening…">
              Set up auto-pay
            </PrimaryButton>
          ) : null}
        </div>
      )}
      {online.autopay.environment === "sandbox" ? (
        <p className="mt-4 text-xs font-medium text-amber-700">Test mode: mandates are created in Cashfree&apos;s sandbox and no real money is debited.</p>
      ) : null}
      <ConfirmDialog
        open={confirmOff}
        tone="danger"
        title="Turn off auto-pay?"
        confirmLabel="Turn off"
        busy={busy}
        onConfirm={() => void turnOff()}
        onClose={() => setConfirmOff(false)}
      >
        Renewals will no longer be charged automatically. You will need to pay each renewal invoice from this page before your plan renews.
      </ConfirmDialog>
    </Panel>
  );
}

/* ── Refunds ───────────────────────────────────────────────────────────── */

const REQUEST_STATUS: Record<RefundRequestView["status"], { label: string; tone: "green" | "amber" | "red" | "slate" | "sky" }> = {
  open: { label: "With the platform team", tone: "amber" },
  refunding: { label: "Refund on its way", tone: "sky" },
  refunded: { label: "Refunded", tone: "green" },
  declined: { label: "Declined", tone: "slate" },
  failed: { label: "Being retried", tone: "amber" },
};

export function RefundsPanel({ editable, refreshKey }: { editable: boolean; refreshKey?: number }) {
  const [rows, setRows] = useState<OrgPaymentRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<OrgPaymentRow | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    orgAdmin
      .billingPayments()
      .then((r) => setRows(r.payments))
      .catch((e) => setError(errorText(e)));
  }, []);
  useEffect(() => load(), [load, refreshKey]);

  const send = async () => {
    if (!asking) return;
    setBusy(true);
    try {
      await orgAdmin.requestRefund(asking.id, reason.trim());
      toast.success("Refund request sent. The platform team will let you know.");
      setAsking(null);
      setReason("");
      load();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const online = (rows ?? []).filter((p) => p.onlineRefund);
  if (rows && !online.length) return null;

  return (
    <Panel
      title="Refunds"
      description="Ask for a refund on a payment made online. The platform team reviews every request under the refund policy; an approved refund goes back to how you paid, usually within 5–7 working days."
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!rows ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {online.map((p) => (
            <li key={p.id} className="flex flex-col gap-2 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-medium text-slate-900">
                  {paise(p.amountMinor)}
                  <span className="ml-1.5 text-xs font-normal text-slate-500">
                    · {formatDate(p.receivedAt)}
                    {p.invoiceNumber ? ` · invoice ${p.invoiceNumber}` : ""} · ref {p.reference}
                  </span>
                </p>
                {p.refundedMinor ? <p className="text-xs text-emerald-700">{paise(p.refundedMinor)} refunded</p> : null}
                {p.request ? (
                  <p className="text-xs text-slate-600">
                    Request {formatDate(p.request.createdAt)}: {REQUEST_STATUS[p.request.status].label.toLowerCase()}
                    {p.request.approvedMinor ? ` (${paise(p.request.approvedMinor)})` : ""}
                    {p.request.note ? ` — “${p.request.note}”` : ""}
                    {p.request.arn ? ` · bank ref ${p.request.arn}` : ""}
                  </p>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                {p.request ? <Badge tone={REQUEST_STATUS[p.request.status].tone}>{REQUEST_STATUS[p.request.status].label}</Badge> : null}
                {editable && p.canRequest ? (
                  <QuietButton size="sm" onClick={() => setAsking(p)}>
                    <RotateCcw className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                    Request a refund
                  </QuietButton>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={Boolean(asking)}
        title="Request a refund"
        confirmLabel="Send request"
        busy={busy}
        onConfirm={() => (reason.trim().length >= 3 ? void send() : toast.error("Tell us why, in a few words."))}
        onClose={() => setAsking(null)}
      >
        {asking ? (
          <div className="space-y-4">
            <p>
              Payment of <strong>{paise(asking.amountMinor)}</strong> on {formatDate(asking.receivedAt)}.
            </p>
            {asking.policy ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
                <p className="flex items-center gap-1.5 font-medium text-slate-900">
                  <BadgeCheck className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  Under the refund policy: {asking.policy.amountMinor > 0 ? paise(asking.policy.amountMinor) : "no refund"}
                </p>
                <p className="mt-1 text-slate-600">{asking.policy.explanation}</p>
                {asking.policy.amountMinor === 0 ? <p className="mt-1 text-slate-600">You can still ask; the platform team decides every request.</p> : null}
              </div>
            ) : null}
            <Field label="Why do you want a refund?">
              <textarea className={inputClass} rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
          </div>
        ) : null}
      </ConfirmDialog>
    </Panel>
  );
}
