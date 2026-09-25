"use client";

/**
 * A parent's dashboard — exactly what a parent account can do, and nothing it
 * cannot.
 *
 * The server lets a parent read two things: the children the institute has
 * CONFIRMED, and those children's published results. Every other route answers
 * PARENT_SCOPE, which is why a parent no longer lands on the student dashboard
 * (whose every section would be refused). Adding a child is a request with the
 * same proof as registration — the student's code and the phone on the
 * student's account — and the institute confirms it before the child appears.
 */

import React, { useCallback, useEffect, useState } from "react";
import Protected from "@/components/Protected";
import { apiFetch } from "@/lib/api";
import { useTenant } from "@/lib/tenant/context";

interface Ward {
  id: string;
  name: string;
  classLevel?: string;
  batch?: string;
}

interface WardResult {
  id: string;
  exam: { title?: string; subject?: string } | null;
  percentage: number | null;
  submittedAt?: string;
}

function WardResults({ ward }: { ward: Ward }) {
  const [results, setResults] = useState<WardResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    apiFetch(`/parent/wards/${encodeURIComponent(ward.id)}/results`)
      .then((d) => setResults(((d as { results?: WardResult[] })?.results) ?? []))
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load results."));
  }, [ward.id]);
  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!results) return <p className="text-sm text-slate-500">Loading results…</p>;
  if (!results.length) {
    return <p className="text-sm text-slate-500">No published results yet. They appear here when the institute releases them.</p>;
  }
  return (
    <ul className="divide-y divide-slate-100">
      {results.map((r) => (
        <li key={r.id} className="flex items-center justify-between gap-4 py-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 truncate">{r.exam?.title ?? "Exam"}</p>
            <p className="text-xs text-slate-500">
              {[r.exam?.subject, r.submittedAt ? new Date(r.submittedAt).toLocaleDateString("en-IN") : null].filter(Boolean).join(" · ")}
            </p>
          </div>
          <span
            className={`text-lg font-semibold ${
              r.percentage === null ? "text-slate-400" : r.percentage >= 75 ? "text-emerald-600" : r.percentage >= 40 ? "text-slate-900" : "text-red-600"
            }`}
          >
            {r.percentage === null ? "—" : `${Math.round(r.percentage)}%`}
          </span>
        </li>
      ))}
    </ul>
  );
}

function AddChild({ onSent }: { onSent: () => void }) {
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const submit = async () => {
    if (!code.trim() || phone.replace(/\D/g, "").length < 8) {
      setMessage({ tone: "error", text: "Enter the student code and the phone number on your child's account." });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = (await apiFetch("/parent/wards/link-request", {
        method: "POST",
        body: JSON.stringify({ wardCode: code.trim(), wardPhone: phone.trim() }),
      })) as { message?: string };
      setMessage({ tone: "ok", text: res?.message ?? "Request sent." });
      setCode("");
      setPhone("");
      onSent();
    } catch (e) {
      setMessage({ tone: "error", text: e instanceof Error ? e.message : "Could not send the request." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
      <h2 className="text-base font-semibold text-slate-900">Add another child</h2>
      <p className="mt-1 text-sm text-slate-500">Your institute confirms the request before your child appears here.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <input className="rounded-lg border border-slate-200 px-3 py-2 text-sm" placeholder="Student code" value={code} onChange={(e) => setCode(e.target.value)} />
        <input className="rounded-lg border border-slate-200 px-3 py-2 text-sm" placeholder="Child's registered phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </div>
      {message ? (
        <p className={`mt-3 text-sm ${message.tone === "ok" ? "text-emerald-700" : "text-red-600"}`}>{message.text}</p>
      ) : null}
      <button
        type="button"
        onClick={() => void submit()}
        disabled={busy}
        className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
      >
        {busy ? "Sending…" : "Send request"}
      </button>
    </div>
  );
}

function ParentDashboard() {
  const tenant = useTenant();
  const [wards, setWards] = useState<Ward[] | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    apiFetch("/parent/wards")
      .then((d) => {
        const data = d as { wards?: Ward[]; pendingCount?: number };
        setWards(data?.wards ?? []);
        setPendingCount(data?.pendingCount ?? 0);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load your children."));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const orgName = tenant.organizationName;

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 p-4 lg:p-8 font-poppins">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">{orgName ?? "Your institute"}</p>
            <h1 className="text-2xl font-semibold text-slate-900">
              {wards && wards.length === 1 ? `${wards[0].name.split(/\s+/)[0]}'s progress` : "Your children's progress"}
            </h1>
          </div>
        </header>

        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        {!wards && !error ? <p className="text-sm text-slate-500">Loading…</p> : null}

        {wards && wards.length === 0 && pendingCount === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 text-sm text-slate-600">
            No children are linked to your account yet. Add your child below with the student code from your
            institute and the phone number on their account.
          </div>
        ) : null}

        {wards?.map((ward) => (
          <div key={ward.id} className="bg-white rounded-xl border border-slate-200 shadow-sm">
            <button
              type="button"
              onClick={() => setOpen(open === ward.id ? null : ward.id)}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
              aria-expanded={open === ward.id}
            >
              <div>
                <p className="text-base font-semibold text-slate-900">{ward.name}</p>
                <p className="text-xs text-slate-500">{[ward.classLevel, ward.batch].filter(Boolean).join(" · ")}</p>
              </div>
              <span className="text-sm text-emerald-700">{open === ward.id ? "Hide results" : "Show results"}</span>
            </button>
            {open === ward.id ? (
              <div className="border-t border-slate-100 px-5 py-2">
                <WardResults ward={ward} />
              </div>
            ) : null}
          </div>
        ))}

        {pendingCount > 0 ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
            {pendingCount === 1 ? "1 request is waiting" : `${pendingCount} requests are waiting`} for your institute to
            confirm.
          </div>
        ) : null}

        <AddChild onSent={load} />
      </div>
    </main>
  );
}

export default function ParentPage() {
  return (
    <Protected requiredRole="parent">
      <ParentDashboard />
    </Protected>
  );
}
