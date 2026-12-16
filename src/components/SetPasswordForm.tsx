"use client";

/**
 * Choosing a password from a one-time link — an invitation or a reset.
 *
 * The token in the link is the only credential: it names one account, works
 * once, and expires. Nothing on this page reveals whose account it is until
 * the server accepts the token.
 *
 * Links are issued by the organization system (App Management, or the
 * platform console), so this always talks to it — there is no session yet to
 * say otherwise.
 */

import React, { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import PublicShell from "@/components/public/PublicShell";

export default function SetPasswordForm({ mode }: { mode: "invite" | "reset" }) {
  const params = useSearchParams();
  const token = params?.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== confirm) return setError("The two passwords do not match.");
    setBusy(true);
    try {
      const res = (await apiFetch(mode === "invite" ? "/auth/accept-invite" : "/auth/reset-password-link", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      })) as { message?: string; email?: string };
      setDone(res?.email ? `${res.message ?? "Done."} Sign in as ${res.email}.` : res?.message ?? "Done.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "That did not work.");
    } finally {
      setBusy(false);
    }
  };

  const title = mode === "invite" ? "Set up your account" : "Choose a new password";
  const field =
    "w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none focus:border-transparent focus:ring-2";

  return (
    <PublicShell>
      <div className="mx-auto w-full max-w-md px-4 py-10 sm:py-16">
        <div className="rounded-2xl bg-white p-6 shadow-xl shadow-slate-200/60 ring-1 ring-slate-200 sm:p-8">
          <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
          {!token ? (
            <p className="mt-3 text-sm text-red-600">This link is incomplete. Ask your institute for a new one.</p>
          ) : done ? (
            <div className="mt-4 space-y-4">
              <p className="rounded-lg bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 ring-1 ring-emerald-200">{done}</p>
              <Link href="/login" className="bg-brand inline-flex rounded-lg px-4 py-2.5 text-sm font-semibold shadow-sm hover:opacity-90">
                Go to sign in
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-4 space-y-4">
              <p className="text-sm text-slate-500">
                {mode === "invite"
                  ? "Your institute created an account for you. Choose the password you will sign in with."
                  : "Choose a new password. Every other device signed in to your account will be signed out."}
              </p>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">Password</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  className={field}
                  style={{ ["--tw-ring-color" as string]: "var(--brand-primary)" }}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">Confirm password</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  className={field}
                  style={{ ["--tw-ring-color" as string]: "var(--brand-primary)" }}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </label>
              {error ? (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {error}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={busy}
                className="bg-brand w-full rounded-lg px-4 py-2.5 text-sm font-semibold shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {busy ? "Saving…" : mode === "invite" ? "Create my password" : "Change password"}
              </button>
            </form>
          )}
        </div>
      </div>
    </PublicShell>
  );
}
