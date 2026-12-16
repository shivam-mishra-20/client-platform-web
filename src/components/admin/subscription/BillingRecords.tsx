"use client";

/**
 * The institute's billing records: invoices (view / PDF), payments the
 * platform recorded, earlier requests, and the billing details printed on
 * invoices. All scoped by the server to the signed-in administrator's own
 * institute; nothing here marks anything paid.
 */

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { FileText, Download } from "lucide-react";
import { authFetch } from "@/lib/api";
import { orgAdmin, type OnlineBilling, type OrgBillingDetails, type OrgInvoice, type PlanView, type SubscriptionRequest } from "@/lib/orgAdmin";
import { PayNowButton } from "./OnlinePayments";
import { Badge, Field, Notice, Panel, SaveBar, errorText, inputClass } from "@/components/admin/organization/ui";
import { STATUS, formatDate, paise, rupees } from "./format";

function StatusBadge({ value }: { value?: string | null }) {
  const s = value ? STATUS[value] : undefined;
  return <Badge tone={s?.tone ?? "slate"}>{s?.label ?? value ?? "—"}</Badge>;
}

/** Open an invoice document (HTML in a tab, or PDF as a download) — it needs the session. */
export async function openInvoice(inv: { id: string; number?: string | null }, format: "html" | "pdf") {
  const res = await authFetch(orgAdmin.invoiceDocumentPath(inv.id, format));
  if (!res.ok) {
    throw new Error(
      res.status === 404
        ? "That invoice is not available."
        : res.status === 503
          ? "PDFs can't be made right now. Open the invoice and print it instead."
          : "Could not open the invoice.",
    );
  }
  const url = URL.createObjectURL(await res.blob());
  if (format === "pdf") {
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(inv.number ?? "invoice").replace(/[^\w-]+/g, "-")}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } else {
    window.open(url, "_blank", "noopener");
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function InvoiceActions({ inv }: { inv: { id: string; number?: string | null } }) {
  const run = (format: "html" | "pdf") => openInvoice(inv, format).catch((e) => toast.error(errorText(e)));
  return (
    <span className="inline-flex gap-1">
      <button type="button" onClick={() => void run("html")} className="link-brand inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs font-medium">
        <FileText className="h-3.5 w-3.5" aria-hidden="true" /> View
      </button>
      <button type="button" onClick={() => void run("pdf")} className="link-brand inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs font-medium">
        <Download className="h-3.5 w-3.5" aria-hidden="true" /> PDF
      </button>
    </span>
  );
}

export function Invoices({
  refreshKey,
  online,
  onPaid,
}: {
  refreshKey?: number;
  online?: OnlineBilling | null;
  onPaid?: (message: string) => void;
}) {
  const [invoices, setInvoices] = useState<OrgInvoice[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    orgAdmin
      .invoices()
      .then((r) => setInvoices(r.invoices))
      .catch((e) => setError(errorText(e)));
  }, [refreshKey]);

  const overdue = (invoices ?? []).some((i) => i.status === "issued" && i.overdue);

  return (
    <Panel
      title="Invoices"
      description={
        online?.payments === "on"
          ? "Issued by the platform. Pay online with Pay now, or by the instructions on the invoice; it is marked paid once the payment is confirmed."
          : "Issued by the platform. Pay using the instructions on the invoice; it is marked paid once the payment is confirmed."
      }
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {overdue ? (
        <div className="mb-4">
          <Notice tone="warn">You have an overdue invoice. Pay it to keep everything working.</Notice>
        </div>
      ) : null}
      {!invoices ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : invoices.length === 0 ? (
        <p className="text-sm text-slate-500">No invoices yet. When you buy or renew a plan, its invoice appears here.</p>
      ) : (
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-5 py-2 font-medium">Invoice</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Due / paid</th>
                <th className="px-3 py-2 text-right font-medium">Amount</th>
                <th className="px-5 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/60">
                  <td className="px-5 py-3">
                    <p className="font-medium text-slate-900">{inv.number ?? "—"}</p>
                    <p className="text-xs text-slate-500">
                      {inv.periodStart || inv.periodEnd ? `${formatDate(inv.periodStart)} – ${formatDate(inv.periodEnd)}` : inv.lines[0]?.description}
                    </p>
                  </td>
                  <td className="px-3 py-3">
                    <StatusBadge value={inv.status} />
                    {inv.status === "issued" && inv.overdue ? <span className="ml-1.5 text-xs font-medium text-red-600">Overdue</span> : null}
                  </td>
                  <td className="px-3 py-3 text-slate-700">
                    {inv.status === "issued" ? formatDate(inv.dueAt) : inv.status === "paid" ? `Paid ${formatDate(inv.paidAt)}` : "—"}
                  </td>
                  <td className="px-3 py-3 text-right font-medium tabular-nums text-slate-900">{paise(inv.totalMinor)}</td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    <span className="inline-flex items-center gap-2">
                      <InvoiceActions inv={inv} />
                      {inv.status === "issued" && onPaid ? (
                        <PayNowButton invoiceId={inv.id} amountMinor={inv.balanceMinor ?? inv.totalMinor} online={online ?? null} onPaid={onPaid} size="sm" />
                      ) : null}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

export function Payments({ payments }: { payments: NonNullable<PlanView["billing"]>["payments"] }) {
  return (
    <Panel title="Payment history" description="Payments the platform has received and recorded for your institute.">
      {!payments.length ? (
        <p className="text-sm text-slate-500">No payments recorded yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {payments.map((p) => (
            <li key={p.id} className="flex flex-col gap-1 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-medium text-slate-900">
                  {rupees(p.amount)}{" "}
                  <span className="text-xs font-normal text-slate-500">
                    · {formatDate(p.receivedAt)} · {p.method.replace("_", " ")} · ref {p.reference}
                  </span>
                </p>
                {p.periodEnd ? <p className="text-xs text-slate-500">Covers until {formatDate(p.periodEnd)}</p> : null}
                {p.failureReason ? <p className="text-xs text-red-600">{p.failureReason}</p> : null}
              </div>
              <StatusBadge value={p.status} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const KIND_LABEL: Record<SubscriptionRequest["kind"], string> = {
  renewal: "Renewal",
  upgrade: "Upgrade",
  downgrade: "Downgrade",
  cancellation: "Cancellation",
};

export function Requests({ refreshKey }: { refreshKey?: number }) {
  const [requests, setRequests] = useState<SubscriptionRequest[] | null>(null);
  useEffect(() => {
    orgAdmin
      .requests()
      .then((r) => setRequests(r.requests))
      .catch(() => setRequests([]));
  }, [refreshKey]);
  if (!requests?.length) return null;
  return (
    <Panel title="Messages to the platform team" description="Questions and quote requests you sent, and their answers.">
      <ul className="divide-y divide-slate-100">
        {requests.map((r) => (
          <li key={r._id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">
                {KIND_LABEL[r.kind]}
                {r.planKey ? ` · ${r.planKey}` : ""}
                <span className="ml-2 text-xs font-normal text-slate-500">{formatDate(r.createdAt)}</span>
              </p>
              {r.message ? <p className="text-xs text-slate-500">{r.message}</p> : null}
              {r.resolution ? <p className="text-xs text-slate-700">Reply: {r.resolution}</p> : null}
            </div>
            <StatusBadge value={r.status} />
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/* ── The institute's billing details, printed on its invoices ─────────── */

const FIELDS: { key: keyof OrgBillingDetails; label: string; hint?: string; type?: string; optional?: boolean }[] = [
  { key: "legalName", label: "Registered name", hint: "As it should appear on invoices." },
  { key: "gstin", label: "GSTIN", hint: "Your state is filled in from it.", optional: true },
  { key: "email", label: "Billing email", type: "email" },
  { key: "phone", label: "Phone" },
  { key: "city", label: "City" },
  { key: "pincode", label: "PIN code" },
];

export function BillingDetails({ editable, onSaved }: { editable: boolean; onSaved?: () => void }) {
  const [form, setForm] = useState<OrgBillingDetails | null>(null);
  const [saved, setSaved] = useState<string>("");
  const [states, setStates] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    orgAdmin
      .billingDetails()
      .then((r) => {
        setForm(r.billing);
        setSaved(JSON.stringify(r.billing));
        setStates(r.stateCodes);
      })
      .catch((e) => setError(errorText(e)));
  }, []);

  const dirty = form !== null && JSON.stringify(form) !== saved;

  const save = async () => {
    if (!form) return;
    setBusy(true);
    setError(null);
    try {
      const { name: _name, ...body } = form;
      void _name;
      const r = await orgAdmin.saveBillingDetails(body);
      setForm(r.billing);
      setSaved(JSON.stringify(r.billing));
      toast.success("Billing details saved");
      onSaved?.();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const set = (k: keyof OrgBillingDetails) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...(f ?? {}), [k]: e.target.value }));

  return (
    <>
      <Panel title="Billing details" description="Printed on your invoices as the buyer. Changes apply to invoices issued from now on.">
        {error ? (
          <div className="mb-4">
            <Notice tone="error">{error}</Notice>
          </div>
        ) : null}
        {!form ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {FIELDS.map((f) => (
                <Field key={f.key} label={f.label} hint={f.hint} optional={f.optional}>
                  <input className={inputClass} type={f.type ?? "text"} value={form[f.key] ?? ""} disabled={!editable} onChange={set(f.key)} />
                </Field>
              ))}
              <Field label="State" hint="Decides the tax on your invoices.">
                <select className={inputClass} value={form.stateCode ?? ""} disabled={!editable} onChange={set("stateCode")}>
                  <option value="">Not set</option>
                  {Object.entries(states).map(([code, name]) => (
                    <option key={code} value={code}>
                      {name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Address">
              <textarea className={inputClass} rows={2} value={form.address ?? ""} disabled={!editable} onChange={set("address")} />
            </Field>
            {!editable ? <p className="text-xs text-slate-500">Only administrators who manage settings can change these.</p> : null}
          </div>
        )}
      </Panel>
      {editable ? (
        <SaveBar
          dirty={dirty}
          busy={busy}
          onSave={() => void save()}
          onDiscard={() => setForm(JSON.parse(saved || "{}"))}
          label="Save billing details"
        />
      ) : null}
    </>
  );
}
