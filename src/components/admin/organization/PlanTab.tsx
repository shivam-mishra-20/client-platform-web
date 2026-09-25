"use client";

/** The institute's plan and modules — read-only; the platform manages them. */

import React, { useEffect, useState } from "react";
import { orgAdmin, type PlanView } from "@/lib/orgAdmin";
import { Notice, Panel, errorText } from "./ui";

export default function PlanTab() {
  const [plan, setPlan] = useState<PlanView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    orgAdmin.plan().then(setPlan).catch((e) => setError(errorText(e)));
  }, []);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!plan) return <p className="text-sm text-slate-500">Loading…</p>;

  const enabled = plan.modules.filter((m) => m.enabled);
  const available = plan.modules.filter((m) => !m.enabled && m.tier !== "core");
  const limits = Object.entries(plan.limits ?? {});

  return (
    <div className="space-y-5">
      <Notice>Your plan and modules are managed by the platform team. Contact them to change either.</Notice>
      {!plan.writable ? (
        <Notice tone="warn">Your subscription is not active: your data can be read and exported, but not changed.</Notice>
      ) : null}

      <Panel title="Plan">
        <dl className="grid gap-4 sm:grid-cols-3 text-sm">
          <div>
            <dt className="text-slate-500">Plan</dt>
            <dd className="font-medium text-slate-900">{plan.subscription?.plan ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Status</dt>
            <dd className="font-medium text-slate-900 capitalize">{plan.status}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Renews / ends</dt>
            <dd className="font-medium text-slate-900">
              {plan.subscription?.currentPeriodEnd ? new Date(plan.subscription.currentPeriodEnd).toLocaleDateString("en-IN") : "—"}
            </dd>
          </div>
        </dl>
      </Panel>

      <Panel title={`Enabled modules (${enabled.length})`}>
        <ul className="grid gap-2 sm:grid-cols-2">
          {enabled.map((m) => (
            <li key={m.key} className="rounded-lg border border-emerald-100 bg-emerald-50/50 px-3 py-2">
              <p className="text-sm font-medium text-slate-900">{m.name}</p>
              <p className="text-xs text-slate-500">{m.description}</p>
            </li>
          ))}
        </ul>
      </Panel>

      {available.length ? (
        <Panel title="Not in your plan">
          <ul className="grid gap-2 sm:grid-cols-2">
            {available.map((m) => (
              <li key={m.key} className="rounded-lg border border-slate-200 px-3 py-2 opacity-80">
                <p className="text-sm font-medium text-slate-700">{m.name}</p>
                <p className="text-xs text-slate-500">{m.description}</p>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <Panel title="Limits and usage">
        {limits.length ? (
          <ul className="grid gap-2 sm:grid-cols-3 text-sm">
            {limits.map(([k, v]) => (
              <li key={k} className="flex justify-between rounded-lg border border-slate-200 px-3 py-2">
                <span className="text-slate-500">{k}</span>
                <span className="font-medium text-slate-900">{v}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">No limits set on your plan.</p>
        )}
        {!plan.usage.tracked ? (
          <p className="mt-3 text-xs text-slate-500">Usage against these limits is not measured yet, so none is shown.</p>
        ) : null}
      </Panel>
    </div>
  );
}
