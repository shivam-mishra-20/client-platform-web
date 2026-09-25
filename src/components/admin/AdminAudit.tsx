"use client";

/**
 * The institute's own history: what its people did, and what platform staff
 * did to its organization. Both come from `/api/org-admin/audit`, which reads
 * only this organization's records; platform staff appear as a role, since
 * their identities are the platform's, not the institute's.
 */

import React, { useCallback, useEffect, useState } from "react";
import { orgAdmin, type AuditItem } from "@/lib/orgAdmin";

function actorOf(item: AuditItem): string {
  if (!item.actor) return "—";
  if (typeof item.actor === "string") return item.actor;
  return item.actor.name ? `${item.actor.name}${item.actor.role ? ` (${item.actor.role})` : ""}` : item.actor.email ?? "—";
}

function humanize(action: string): string {
  return action.replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function AdminAudit() {
  const [source, setSource] = useState<"tenant" | "platform">("tenant");
  const [items, setItems] = useState<AuditItem[]>([]);
  const [total, setTotal] = useState<number | undefined>(undefined);
  const [skip, setSkip] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await orgAdmin.audit(source, skip);
      setItems(res.items);
      setTotal(res.total);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the history.");
    } finally {
      setLoading(false);
    }
  }, [source, skip]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">History</h3>
          <p className="text-sm text-slate-500">Changes made in your institute, newest first.</p>
        </div>
        <select
          aria-label="Whose actions"
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          value={source}
          onChange={(e) => {
            setSkip(0);
            setSource(e.target.value as "tenant" | "platform");
          }}
        >
          <option value="tenant">Your institute&apos;s people</option>
          <option value="platform">Platform staff</option>
        </select>
      </div>
      {error ? <p className="px-5 py-4 text-sm text-red-600">{error}</p> : null}
      {loading ? (
        <p className="px-5 py-4 text-sm text-slate-500">Loading…</p>
      ) : items.length === 0 ? (
        <p className="px-5 py-6 text-sm text-slate-500">Nothing recorded yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((item, i) => (
            <li key={item.id ?? `${item.action}-${i}`} className="px-5 py-3">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm font-medium text-slate-900">{humanize(item.action)}</p>
                <p className="text-xs text-slate-500">{new Date(item.at).toLocaleString("en-IN")}</p>
              </div>
              <p className="text-xs text-slate-500">{actorOf(item)}</p>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm">
        <button type="button" className="text-slate-600 disabled:opacity-40" disabled={skip === 0} onClick={() => setSkip(Math.max(0, skip - 50))}>
          Newer
        </button>
        <span className="text-xs text-slate-400">{total !== undefined ? `${Math.min(skip + items.length, total)} of ${total}` : ""}</span>
        <button type="button" className="text-slate-600 disabled:opacity-40" disabled={items.length < 50} onClick={() => setSkip(skip + 50)}>
          Older
        </button>
      </div>
    </div>
  );
}
