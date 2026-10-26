"use client";

/**
 * Building blocks shared by the institute's admin screens (Organization
 * settings, Subscription & billing, Design Studio).
 *
 * Colour comes from the institute's own brand tokens (`--brand-*`, set from
 * its branding by lib/tenant/branding.ts), never a fixed palette: buttons wear
 * its primary, selected states its tint, and text its contrast-safe "ink", so
 * a yellow or lime brand stays readable. Status colours (success, warning,
 * error) stay fixed — they mean the same thing for every institute.
 */

import React from "react";

export function Panel({
  title,
  description,
  action,
  children,
  id,
}: {
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] scroll-mt-24">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-slate-100 px-5 py-4">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-slate-900">{title}</h3>
          {description ? <p className="mt-1 text-sm leading-relaxed text-slate-500">{description}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </header>
      <div className="px-5 py-5">{children}</div>
    </section>
  );
}

export function Field({
  label,
  hint,
  children,
  optional,
}: {
  label: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
  optional?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline gap-2 text-sm font-medium text-slate-700">
        {label}
        {optional ? <span className="text-xs font-normal text-slate-400">Optional</span> : null}
      </span>
      {children}
      {hint ? <span className="block mt-1.5 text-xs leading-relaxed text-slate-500">{hint}</span> : null}
    </label>
  );
}

export const inputClass =
  "field-brand w-full px-3 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-900 text-sm placeholder:text-slate-400 transition-shadow disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed";

export function PrimaryButton({
  children,
  busy,
  disabled,
  onClick,
  type = "button",
  busyLabel = "Saving…",
  size = "md",
}: {
  children: React.ReactNode;
  busy?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  type?: "button" | "submit";
  busyLabel?: string;
  size?: "sm" | "md";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={busy || disabled}
      className={`btn-brand inline-flex items-center justify-center gap-2 rounded-lg font-semibold shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${
        size === "sm" ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"
      }`}
    >
      {busy ? (
        <>
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
          {busyLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function QuietButton({
  children,
  onClick,
  disabled,
  tone = "neutral",
  size = "md",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: "neutral" | "danger" | "brand";
  size?: "sm" | "md";
}) {
  const color =
    tone === "danger"
      ? "border-red-200 text-red-600 hover:bg-red-50"
      : tone === "brand"
        ? "border-brand-soft text-brand-ink hover:bg-brand-tint"
        : "border-slate-200 text-slate-700 hover:bg-slate-50";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-lg border bg-white font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${
        size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-3 py-2 text-sm"
      } ${color}`}
    >
      {children}
    </button>
  );
}

export function Notice({
  tone = "info",
  children,
  title,
}: {
  tone?: "info" | "warn" | "error" | "success";
  children: React.ReactNode;
  title?: React.ReactNode;
}) {
  const styles = {
    info: "bg-sky-50 border-sky-200 text-sky-900",
    warn: "bg-amber-50 border-amber-200 text-amber-900",
    error: "bg-red-50 border-red-200 text-red-800",
    success: "bg-emerald-50 border-emerald-200 text-emerald-900",
  }[tone];
  return (
    <div className={`rounded-xl border px-4 py-3 text-sm leading-relaxed ${styles}`} role={tone === "error" ? "alert" : undefined}>
      {title ? <p className="font-semibold">{title}</p> : null}
      <div className={title ? "mt-1" : undefined}>{children}</div>
    </div>
  );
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

/* ── Page structure ────────────────────────────────────────────────────── */

/** A square tile holding an icon, in the institute's tint. */
export function IconTile({ children, size = 40, tone = "brand" }: { children: React.ReactNode; size?: number; tone?: "brand" | "secondary" | "slate" }) {
  const cls =
    tone === "secondary" ? "bg-brand-secondary-soft text-brand-secondary-ink" : tone === "slate" ? "bg-slate-100 text-slate-600" : "bg-brand-soft text-brand-ink";
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-xl ${cls}`} style={{ width: size, height: size }} aria-hidden="true">
      {children}
    </span>
  );
}

/**
 * The top of a settings section: what it is, in one sentence, and — folded
 * away until asked for — how it works. Every section answers "what does this
 * do?" before it asks anything of the reader.
 */
export function SectionHeader({
  icon,
  title,
  description,
  help,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: React.ReactNode;
  help?: { title?: string; points: React.ReactNode[] };
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          {icon ? <IconTile size={44}>{icon}</IconTile> : null}
          <div className="min-w-0">
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">{title}</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-500">{description}</p>
          </div>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {help ? <HelpTips title={help.title} points={help.points} /> : null}
    </div>
  );
}

/** "How this works" — collapsed by default, so it helps without crowding. */
export function HelpTips({ title = "How this works", points }: { title?: string; points: React.ReactNode[] }) {
  return (
    <details className="group mt-4 rounded-xl border border-brand-soft bg-brand-tint px-4 py-3 text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-brand-ink [&::-webkit-details-marker]:hidden">
        <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden="true">
          <path fillRule="evenodd" d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-7-4a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM9 9a.75.75 0 0 0 0 1.5h.253a.25.25 0 0 1 .244.304l-.459 2.066A1.75 1.75 0 0 0 10.747 15H11a.75.75 0 0 0 0-1.5h-.253a.25.25 0 0 1-.244-.304l.459-2.066A1.75 1.75 0 0 0 9.253 9H9Z" clipRule="evenodd" />
        </svg>
        {title}
        <svg viewBox="0 0 20 20" fill="currentColor" className="ml-auto h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true">
          <path fillRule="evenodd" d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
        </svg>
      </summary>
      <ul className="mt-3 space-y-2 text-slate-600">
        {points.map((p, i) => (
          <li key={i} className="flex gap-2 leading-relaxed">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--brand-primary)]" aria-hidden="true" />
            <span>{p}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/**
 * Sticky bar at the bottom of a form section: appears when there are unsaved
 * changes, so "Save" is always next to where the reader is — not on the first
 * card of a long page.
 */
export function SaveBar({
  dirty,
  busy,
  onSave,
  onDiscard,
  label = "Save changes",
}: {
  dirty: boolean;
  busy?: boolean;
  onSave: () => void;
  onDiscard?: () => void;
  label?: string;
}) {
  if (!dirty && !busy) return null;
  return (
    <div className="sticky bottom-4 z-20 mt-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-lg shadow-slate-900/10 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2 text-sm text-slate-700">
          <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
          You have unsaved changes.
        </p>
        <div className="flex gap-2">
          {onDiscard ? (
            <QuietButton onClick={onDiscard} disabled={busy}>
              Discard
            </QuietButton>
          ) : null}
          <PrimaryButton busy={busy} onClick={onSave}>
            {label}
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}

/** A small rounded status label. */
export function Badge({
  children,
  tone = "slate",
}: {
  children: React.ReactNode;
  tone?: "slate" | "brand" | "green" | "amber" | "red" | "sky";
}) {
  const cls = {
    slate: "bg-slate-100 text-slate-700",
    brand: "bg-brand-soft text-brand-ink",
    green: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
    amber: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
    red: "bg-red-50 text-red-700 ring-1 ring-red-200",
    sky: "bg-sky-50 text-sky-700 ring-1 ring-sky-200",
  }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>{children}</span>;
}

/** Loading placeholder for a section. */
export function SectionSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="h-4 w-40 animate-pulse rounded bg-slate-100" />
          <div className="mt-3 h-3 w-72 max-w-full animate-pulse rounded bg-slate-100" />
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A modal confirmation, for actions that change money or access. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  tone = "brand",
  busy,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: React.ReactNode;
  confirmLabel: string;
  tone?: "brand" | "danger";
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-4 sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={() => !busy && onClose()} />
      <div className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className={`h-1.5 ${tone === "danger" ? "bg-red-500" : "bg-brand-gradient"}`} />
        <div className="px-6 py-5">
          <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
          <div className="mt-3 text-sm leading-relaxed text-slate-600">{children}</div>
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-4 sm:flex-row sm:justify-end">
          <QuietButton onClick={onClose} disabled={busy}>
            Not now
          </QuietButton>
          {tone === "danger" ? (
            <button
              type="button"
              onClick={onConfirm}
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {busy ? "Working…" : confirmLabel}
            </button>
          ) : (
            <PrimaryButton busy={busy} busyLabel="Working…" onClick={onConfirm}>
              {confirmLabel}
            </PrimaryButton>
          )}
        </div>
      </div>
    </div>
  );
}
