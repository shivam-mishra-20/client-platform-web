"use client";

/**
 * The one sign-in form — for every account, in every system.
 *
 * There is no role to choose. The account's system, organization and role are
 * all decided AFTER the credentials are accepted (lib/loginResolver.ts), and
 * `/dashboard` routes from there: an organization's administrator to App
 * Management, a legacy account to the screens it has always had.
 */

import React, { useState } from "react";
import { login, LoginError } from "../lib/auth";
import { InlineLoader } from "./ElegantLoader";

export default function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await login({ email, password });
      // A full page load: every module reads the new session from scratch —
      // including which system its requests go to.
      window.location.replace("/dashboard");
    } catch (err) {
      setError(err instanceof LoginError || err instanceof Error ? err.message : "Sign-in failed. Please try again.");
      setBusy(false);
    }
  }

  const field =
    "block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-transparent focus:ring-2";

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate data-testid="login-form">
      <div>
        <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-700">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={field}
          style={{ ["--tw-ring-color" as string]: "var(--brand-primary)" }}
          placeholder="you@example.com"
          disabled={busy}
        />
      </div>

      <div>
        <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-slate-700">
          Password
        </label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${field} pr-16`}
            style={{ ["--tw-ring-color" as string]: "var(--brand-primary)" }}
            disabled={busy}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-slate-500 hover:text-slate-800"
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
      </div>

      {error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700" data-testid="login-error">
          {error}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={busy || !email.trim() || !password}
        className="bg-brand flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold shadow-sm transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 ring-brand"
      >
        {busy ? (
          <>
            <InlineLoader />
            <span>Signing in…</span>
          </>
        ) : (
          "Sign in"
        )}
      </button>

      <div className="pt-1 text-center">
        <button
          type="button"
          onClick={() => setHelpOpen((v) => !v)}
          className="text-sm font-medium text-slate-500 hover:text-slate-800"
          aria-expanded={helpOpen}
        >
          Forgot your password?
        </button>
        {helpOpen ? (
          <p className="mt-2 rounded-lg bg-slate-50 px-3.5 py-2.5 text-left text-sm text-slate-600 ring-1 ring-slate-200">
            Ask your institute&apos;s administrator to send you a password reset link. It works once, and you choose the
            new password yourself — nobody else ever sees it.
          </p>
        ) : null}
      </div>
    </form>
  );
}
