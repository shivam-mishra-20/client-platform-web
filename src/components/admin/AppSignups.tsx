"use client";

/**
 * Everyone who created their own account in the institute's app, whatever
 * happened next.
 *
 * The approval queue above it shows only accounts that are WAITING. Under an
 * "Open" policy a student is active the moment they register and never waits,
 * so without this list an institute that just watched a student sign up would
 * find nothing on its Registrations page. This is the record of arrivals; the
 * queue is the to-do list.
 *
 * Scoped by the signed-in session on the server (`/users/registrations`,
 * `registrations.review`), never by the page.
 */

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { InlineLoader } from "@/components/ElegantLoader";

interface SignupAccount {
  _id: string;
  name: string;
  email: string;
  role: "student" | "teacher" | "admin";
  status: "pending" | "approved" | "rejected";
  phone?: string;
  /** Set only on accounts created through public registration. */
  registrationId?: string | null;
  createdAt: string;
}

const STATUS: Record<SignupAccount["status"], { label: string; className: string }> = {
  pending: { label: "Waiting for approval", className: "bg-amber-50 text-amber-700" },
  approved: { label: "Active", className: "bg-emerald-50 text-emerald-700" },
  rejected: { label: "Rejected", className: "bg-red-50 text-red-700" },
};

const when = (value: string) =>
  new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function AppSignups({ refreshKey = 0 }: { refreshKey?: number }) {
  const [accounts, setAccounts] = useState<SignupAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = (await apiFetch("/users/registrations?origin=self&accountType=all&limit=20")) as SignupAccount[];
      // Checked here as well: a server older than `origin=self` ignores it and
      // answers with every account, and this list must never claim an account
      // an administrator created was a sign-up.
      const signups = (Array.isArray(data) ? data : []).filter((a) => a.registrationId && a.role !== "admin");
      setAccounts(signups.slice(0, 20));
    } catch (err) {
      const e = err as { status?: number; message?: string };
      setError(e.status === 403 ? "Your role cannot see registrations." : e.message ?? "Could not load recent sign-ups.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  return (
    <section className="mt-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Signed up in the app</h2>
          <p className="text-sm text-slate-500 mt-1">
            The latest accounts people created themselves, including any that were activated straight away.
          </p>
        </div>
        <button
          onClick={() => void load()}
          disabled={loading}
          className="self-start sm:self-auto px-3 py-2 text-sm border border-slate-200 bg-white rounded-lg hover:bg-slate-50 disabled:opacity-50"
        >
          Refresh
        </button>
      </div>

      <div className="mt-4">
        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 flex items-center gap-3 text-slate-600">
            <InlineLoader /> Loading sign-ups...
          </div>
        ) : error ? (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 text-sm text-slate-600">{error}</div>
        ) : accounts.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 text-sm text-slate-500">
            No one has created an account in the app yet.
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm divide-y divide-slate-100">
            {accounts.map((a) => (
              <div key={a._id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-slate-900 break-words">{a.name}</div>
                  <div className="text-sm text-slate-500 break-words">
                    {[a.email, a.phone].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <span className="text-xs font-medium text-slate-500 capitalize">{a.role}</span>
                <span className={`px-2 py-1 text-xs font-medium rounded-full ${STATUS[a.status]?.className ?? "bg-slate-100 text-slate-600"}`}>
                  {STATUS[a.status]?.label ?? a.status}
                </span>
                <span className="text-xs text-slate-400 sm:w-32 sm:text-right">{when(a.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
        {accounts.some((a) => a.status === "approved") ? (
          <p className="mt-2 text-xs text-slate-500">
            Active accounts are managed under{" "}
            <Link href="/dashboard/admin/app-management/users" className="text-emerald-700 underline">
              Users
            </Link>
            .
          </p>
        ) : null}
      </div>
    </section>
  );
}
