"use client";

/**
 * Small building blocks shared by the organization settings tabs — the same
 * card, field and notice styling the rest of the admin area uses.
 */

import React from "react";

export function Panel({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-white rounded-xl border border-slate-200 shadow-sm">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-slate-100 px-5 py-4">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </header>
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-slate-700 mb-1">{label}</span>
      {children}
      {hint ? <span className="block mt-1 text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}

export const inputClass =
  "w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none disabled:bg-slate-50 disabled:text-slate-500";

export function PrimaryButton({
  children,
  busy,
  disabled,
  onClick,
  type = "button",
}: {
  children: React.ReactNode;
  busy?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={busy || disabled}
      className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
    >
      {busy ? "Saving…" : children}
    </button>
  );
}

export function QuietButton({
  children,
  onClick,
  disabled,
  tone = "neutral",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: "neutral" | "danger";
}) {
  const color =
    tone === "danger"
      ? "border-red-200 text-red-600 hover:bg-red-50"
      : "border-slate-200 text-slate-700 hover:bg-slate-50";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium disabled:opacity-50 transition-colors ${color}`}
    >
      {children}
    </button>
  );
}

export function Notice({
  tone = "info",
  children,
}: {
  tone?: "info" | "warn" | "error" | "success";
  children: React.ReactNode;
}) {
  const styles = {
    info: "bg-sky-50 border-sky-200 text-sky-800",
    warn: "bg-amber-50 border-amber-200 text-amber-900",
    error: "bg-red-50 border-red-200 text-red-800",
    success: "bg-emerald-50 border-emerald-200 text-emerald-800",
  }[tone];
  return <div className={`rounded-lg border px-4 py-3 text-sm ${styles}`}>{children}</div>;
}

/** Where a change shows up — "immediately" vs "next app build" — straight from the server. */
export function Effect({ effect }: { effect?: { web: string; app: string } }) {
  if (!effect) return null;
  const needsBuild = /next app build/i.test(effect.app);
  return (
    <span className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
      {effect.web !== "not used" ? (
        <span className="rounded-full bg-slate-100 text-slate-600 px-2 py-0.5">Web: {effect.web}</span>
      ) : null}
      {effect.app !== "not used" ? (
        <span
          className={`rounded-full px-2 py-0.5 ${needsBuild ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}
        >
          App: {effect.app}
        </span>
      ) : null}
    </span>
  );
}

export function errorText(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong.";
}

/** A one-time link, shown once, with a copy button. */
export function OneTimeLink({ link, expiresAt, onDone }: { link: string; expiresAt?: string; onDone?: () => void }) {
  const [copied, setCopied] = React.useState(false);
  return (
    <Notice tone="success">
      <p className="font-medium">Share this link with the person yourself.</p>
      <p className="mt-1 text-xs">
        It is shown only now and works once
        {expiresAt ? `, until ${new Date(expiresAt).toLocaleString("en-IN")}` : ""}. The platform has no email
        service yet, so nothing was sent automatically.
      </p>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input readOnly value={link} className={`${inputClass} font-mono text-xs`} onFocus={(e) => e.target.select()} />
        <QuietButton
          onClick={() => {
            void navigator.clipboard?.writeText(link).then(() => setCopied(true));
          }}
        >
          {copied ? "Copied" : "Copy link"}
        </QuietButton>
        {onDone ? <QuietButton onClick={onDone}>Done</QuietButton> : null}
      </div>
    </Notice>
  );
}
