"use client";

/**
 * An institute administrator's home in App Management.
 *
 * Built to answer, in order: is anything waiting for me? how big is my
 * institute? where do I go to do X? what is left to set up? what plan am I on?
 * Everything is in the institute's own colours (brand tokens), and every
 * shortcut goes through the same gate table as the sidebar, so nothing is
 * offered that this institute's plan or this administrator's role cannot open.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Circle,
  ClipboardList,
  CreditCard,
  FileText,
  FolderOpen,
  GraduationCap,
  Layers,
  Palette,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useTenant } from "@/lib/tenant/context";
import { visible } from "@/lib/tenant/access";
import { gateForHref } from "@/lib/tenant/registry";
import { useSession } from "@/lib/useSession";
import { useBrand } from "@/lib/useBrand";
import BrandMark from "@/components/brand/BrandMark";
import { orgAdmin, type OrgOverview, type PlanView, type SelfServeState } from "@/lib/orgAdmin";

const AM = "/dashboard/admin/app-management";

type Shortcut = { title: string; description: string; href: string; icon: LucideIcon };

const SHORTCUT_GROUPS: { label: string; items: Shortcut[] }[] = [
  {
    label: "People",
    items: [
      { title: "Invite people", description: "Teachers, students or admins", href: `${AM}/organization?tab=people`, icon: UserPlus },
      { title: "Registrations", description: "Approve sign-ups", href: `${AM}/registrations`, icon: UserCheck },
      { title: "All users", description: "Find, edit or remove", href: `${AM}/users`, icon: Users },
      { title: "Batches", description: "Group your students", href: `${AM}/batches`, icon: Layers },
    ],
  },
  {
    label: "Teaching & exams",
    items: [
      { title: "Exams", description: "Create and publish", href: `${AM}/exams`, icon: ClipboardList },
      { title: "Question bank", description: "Write and organise", href: `${AM}/question-bank`, icon: BookOpen },
      { title: "Create paper", description: "A printable paper", href: `${AM}/create-paper`, icon: FileText },
      { title: "Schedule", description: "Timetables and classes", href: `${AM}/schedule`, icon: CalendarDays },
      { title: "Courses", description: "Courses you offer", href: `${AM}/courses`, icon: GraduationCap },
      { title: "Resources", description: "Videos and study material", href: `${AM}/resources`, icon: FolderOpen },
    ],
  },
  {
    label: "Your institute",
    items: [
      { title: "Branding & app", description: "Logo, colours, app name", href: `${AM}/organization?tab=branding`, icon: Palette },
      { title: "Academic setup", description: "Classes, subjects, rooms", href: `${AM}/organization?tab=academic`, icon: GraduationCap },
      { title: "Design Studio", description: "Your app's screens", href: `${AM}/design-studio`, icon: Sparkles },
      { title: "Subscription", description: "Plan and invoices", href: `${AM}/subscription`, icon: CreditCard },
    ],
  },
];

const STATUS_LABEL: Record<string, string> = {
  trialing: "Free trial",
  active: "Active",
  past_due: "Payment overdue",
  suspended: "On hold",
  cancelled: "Cancelled",
  expired: "Expired",
};
const POLICY_LABEL: Record<string, string> = { invite: "Invitation only", approval: "Sign-up with approval", open: "Open sign-up" };

const days = (iso?: string | null) => (iso ? Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000) : null);
const fmt = (n?: number | null) => (n === undefined || n === null ? "—" : n.toLocaleString("en-IN"));
const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "");

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function OrganizationDashboard() {
  const tenant = useTenant();
  const session = useSession();
  const brand = useBrand();
  const [overview, setOverview] = useState<OrgOverview | null>(null);
  const [plan, setPlan] = useState<PlanView | null>(null);
  const [selfServe, setSelfServe] = useState<SelfServeState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    // Each call stands alone: a missing permission or a slow endpoint hides
    // one card, never the whole dashboard.
    const [o, p, s] = await Promise.allSettled([orgAdmin.overview(), orgAdmin.plan(), orgAdmin.subscription()]);
    if (o.status === "fulfilled") setOverview(o.value);
    else setError(o.reason instanceof Error ? o.reason.message : "Could not load your institute.");
    setPlan(p.status === "fulfilled" ? p.value : null);
    setSelfServe(s.status === "fulfilled" ? s.value : null);
    setLoading(false);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const groups = useMemo(
    () =>
      SHORTCUT_GROUPS.map((g) => ({
        ...g,
        items: visible(
          tenant.context,
          g.items.map((i) => ({ ...i, ...(gateForHref(i.href.split("?")[0]) ?? {}) })),
        ),
      })).filter((g) => g.items.length),
    [tenant.context],
  );

  const counts = overview?.counts;
  const setup = overview?.setup;
  const billing = plan?.billing;
  const firstName = (session.name ?? "").trim().split(/\s+/)[0];

  // ── Things waiting for the administrator ────────────────────────────────
  const attention: { tone: "amber" | "red" | "brand"; text: string; action: string; href: string }[] = [];
  if (counts?.pendingRegistrations) {
    attention.push({
      tone: "brand",
      text: `${counts.pendingRegistrations} ${counts.pendingRegistrations === 1 ? "person is" : "people are"} waiting for approval`,
      action: "Review",
      href: `${AM}/registrations`,
    });
  }
  if (counts?.pendingParentLinks) {
    attention.push({
      tone: "brand",
      text: `${counts.pendingParentLinks} parent link ${counts.pendingParentLinks === 1 ? "request" : "requests"} to confirm`,
      action: "Review",
      href: `${AM}/parent-requests`,
    });
  }
  if (billing && !billing.platformOwned) {
    if (plan && !plan.writable) {
      attention.push({ tone: "red", text: "Your institute is read-only — renew to make changes again", action: "Renew", href: `${AM}/subscription` });
    } else if (billing.status === "past_due") {
      attention.push({ tone: "red", text: `Payment overdue — full access until ${day(billing.graceEndsAt)}`, action: "Pay now", href: `${AM}/subscription` });
    } else if (billing.cancelAtPeriodEnd) {
      attention.push({
        tone: "amber",
        text: `Your subscription ends on ${day(billing.status === "trialing" ? billing.trialEndsAt : billing.periodEnd)}`,
        action: "Keep it",
        href: `${AM}/subscription`,
      });
    } else if (billing.status === "trialing") {
      const d = days(billing.trialEndsAt);
      if (d !== null && d <= 7) {
        attention.push({ tone: "amber", text: `Free trial ends ${d <= 0 ? "today" : `in ${d} day${d === 1 ? "" : "s"}`}`, action: "Choose a plan", href: `${AM}/subscription?view=plans` });
      }
    } else if (!billing.status && selfServe?.actions.startTrial) {
      attention.push({ tone: "brand", text: "Start a free trial to unlock more features", action: "See plans", href: `${AM}/subscription?view=plans` });
    }
  }
  if (selfServe?.openOrder?.status === "issued") {
    attention.push({
      tone: selfServe.openOrder.overdue ? "red" : "amber",
      text: `Invoice ${selfServe.openOrder.number ?? ""} is waiting for payment`,
      action: "Pay",
      href: `${AM}/subscription`,
    });
  }
  (plan ? Object.values(plan.usage.resources ?? {}) : [])
    .filter((u) => u.over)
    .forEach((u) => attention.push({ tone: "amber", text: `Over your plan's limit for ${u.label.toLowerCase()}`, action: "Upgrade", href: `${AM}/subscription?view=plans` }));

  // ── Setup checklist ──────────────────────────────────────────────────────
  const checklist = setup
    ? [
        { label: "Complete your institute profile", done: setup.profile.filled >= 4, href: `${AM}/organization?tab=profile` },
        { label: "Add your logo and colours", done: setup.branding.logo && setup.branding.colors, href: `${AM}/organization?tab=branding` },
        { label: "Set up classes and subjects", done: Boolean(setup.academic?.customized), href: `${AM}/organization?tab=academic` },
        { label: "Invite your teachers", done: (counts?.teachers ?? 0) > 0, href: `${AM}/organization?tab=people` },
        { label: "Add your students", done: (counts?.students ?? 0) > 0, href: `${AM}/users` },
        {
          label: "Choose a plan",
          done: Boolean(billing?.platformOwned || (billing?.status && ["trialing", "active"].includes(billing.status))),
          href: `${AM}/subscription?view=plans`,
        },
      ]
    : [];
  const doneCount = checklist.filter((c) => c.done).length;

  const studentsUsage = plan?.usage.resources?.students;

  return (
    <main className="mx-auto w-full max-w-7xl p-4 font-poppins sm:p-6 lg:p-8">
      {/* ── Welcome ─────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <span aria-hidden="true" className="bg-brand-gradient absolute inset-x-0 top-0 h-1.5" />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-[0.12] blur-2xl"
          style={{ background: "radial-gradient(circle, var(--brand-primary), transparent 70%)" }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 right-40 h-60 w-60 rounded-full opacity-[0.10] blur-2xl"
          style={{ background: "radial-gradient(circle, var(--brand-secondary), transparent 70%)" }}
        />
        <div className="relative flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <BrandMark name={brand.name} logoUrl={brand.logoUrl} isOrganization={brand.isOrganization} size={64} className="shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-brand-ink">
                {greeting()}
                {firstName ? `, ${firstName}` : ""}
              </p>
              <h1 className="mt-0.5 truncate text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{brand.name}</h1>
              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                {billing && !billing.platformOwned ? (
                  <Chip href={`${AM}/subscription`} icon={CreditCard}>
                    {billing.status ? `${billing.plan?.name ?? "Plan"} · ${STATUS_LABEL[billing.status] ?? billing.status}` : "No plan yet"}
                  </Chip>
                ) : null}
                {setup ? (
                  <Chip href={`${AM}/organization?tab=registration`} icon={ShieldCheck}>
                    {POLICY_LABEL[setup.registrationPolicy] ?? setup.registrationPolicy}
                  </Chip>
                ) : null}
                {setup ? (
                  <Chip href={`${AM}/organization?tab=branding`} icon={Sparkles}>
                    {setup.lastAppBuild?.number ? `App build #${setup.lastAppBuild.number}` : "App not built yet"}
                  </Chip>
                ) : null}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`${AM}/organization`}
              className="btn-brand inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm"
            >
              <Settings className="h-4 w-4" aria-hidden="true" /> Organization settings
            </Link>
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" /> Refresh
            </button>
          </div>
        </div>
      </section>

      {error ? (
        <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
          <p className="font-semibold">Some numbers couldn&apos;t be loaded</p>
          <p className="mt-0.5">{error}</p>
        </div>
      ) : null}

      {/* ── Needs attention ─────────────────────────────────────────────── */}
      {attention.length ? (
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white shadow-sm" aria-labelledby="attention-title">
          <h2 id="attention-title" className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-slate-900">
            <AlertTriangle className="h-4 w-4 text-amber-500" aria-hidden="true" /> Needs your attention
          </h2>
          <ul className="divide-y divide-slate-100">
            {attention.map((a, i) => (
              <li key={i} className="flex items-center justify-between gap-4 px-5 py-3">
                <span className="flex min-w-0 items-center gap-3 text-sm text-slate-700">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 shrink-0 rounded-full ${a.tone === "red" ? "bg-red-500" : a.tone === "amber" ? "bg-amber-500" : "bg-[var(--brand-primary)]"}`}
                  />
                  <span className="truncate">{a.text}</span>
                </span>
                <Link href={a.href} className="link-brand inline-flex shrink-0 items-center gap-1 text-sm font-semibold">
                  {a.action} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* ── Key numbers ─────────────────────────────────────────────────── */}
      <section className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4" aria-label="Key numbers">
        <Stat icon={GraduationCap} label="Students" value={loading ? null : fmt(counts?.students)} href={`${AM}/users`} hint={studentsUsage?.limit ? `of ${fmt(studentsUsage.limit)} on your plan` : "active accounts"} />
        <Stat icon={Users} label="Teachers" value={loading ? null : fmt(counts?.teachers)} href={`${AM}/users`} hint="active accounts" />
        <Stat
          icon={UserCheck}
          label="Waiting for approval"
          value={loading ? null : fmt(counts?.pendingRegistrations)}
          href={`${AM}/registrations`}
          hint={counts?.pendingRegistrations ? "review now" : "all caught up"}
          highlight={Boolean(counts?.pendingRegistrations)}
        />
        <Stat icon={ClipboardList} label="Exams" value={loading ? null : fmt(counts?.exams)} href={`${AM}/exams`} hint="created so far" />
      </section>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* ── Shortcuts ─────────────────────────────────────────────────── */}
        <div className="space-y-6">
          {groups.map((g) => (
            <section key={g.label}>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">{g.label}</h2>
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {g.items.map((item) => (
                  <li key={item.title}>
                    <Link
                      href={item.href}
                      className="group flex h-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-soft hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink" aria-hidden="true">
                        <item.icon className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-900">{item.title}</span>
                        <span className="block truncate text-xs text-slate-500">{item.description}</span>
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-ink" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        {/* ── Setup + plan ──────────────────────────────────────────────── */}
        <aside className="space-y-6">
          {checklist.length ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="setup-title">
              <div className="flex items-center justify-between gap-3">
                <h2 id="setup-title" className="text-sm font-semibold text-slate-900">
                  {doneCount === checklist.length ? "You're all set up" : "Finish setting up"}
                </h2>
                <span className="text-xs font-medium text-slate-500">
                  {doneCount} of {checklist.length}
                </span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={doneCount} aria-valuemin={0} aria-valuemax={checklist.length} aria-label="Setup progress">
                <div className="bg-brand-gradient h-full rounded-full transition-all" style={{ width: `${(doneCount / checklist.length) * 100}%` }} />
              </div>
              <ul className="mt-4 space-y-1">
                {checklist.map((c) => (
                  <li key={c.label}>
                    <Link href={c.href} className="group flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-slate-50">
                      {c.done ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-label="Done" />
                      ) : (
                        <Circle className="h-5 w-5 shrink-0 text-slate-300" aria-label="To do" />
                      )}
                      <span className={c.done ? "text-slate-400 line-through decoration-slate-300" : "font-medium text-slate-700"}>{c.label}</span>
                      {!c.done ? <ArrowRight className="ml-auto h-3.5 w-3.5 text-slate-300 group-hover:text-brand-ink" aria-hidden="true" /> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {billing && !billing.platformOwned ? (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-labelledby="plan-title">
              <div className="bg-brand-gradient h-1" aria-hidden="true" />
              <div className="p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Your plan</p>
                <h2 id="plan-title" className="mt-1 text-lg font-bold text-slate-900">
                  {billing.plan?.name ?? (billing.status ? "Custom arrangement" : "No plan yet")}
                </h2>
                <p className="text-sm text-slate-500">
                  {billing.status === "trialing"
                    ? `Free trial until ${day(billing.trialEndsAt)}`
                    : billing.status === "active"
                      ? billing.periodEnd
                        ? `${billing.cancelAtPeriodEnd ? "Ends" : "Renews"} ${day(billing.periodEnd)}`
                        : "Active"
                      : billing.status
                        ? STATUS_LABEL[billing.status] ?? billing.status
                        : "Try any plan free"}
                </p>
                {studentsUsage && studentsUsage.limit !== null && studentsUsage.limit > 0 && studentsUsage.used !== null ? (
                  <div className="mt-4">
                    <div className="flex items-baseline justify-between text-xs text-slate-600">
                      <span>Students</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {fmt(studentsUsage.used)} / {fmt(studentsUsage.limit)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${studentsUsage.over ? "bg-red-500" : ""}`}
                        style={{
                          width: `${Math.min(100, (studentsUsage.used / studentsUsage.limit) * 100)}%`,
                          ...(studentsUsage.over ? {} : { background: "var(--brand-primary)" }),
                        }}
                      />
                    </div>
                  </div>
                ) : null}
                <Link href={`${AM}/subscription`} className="link-brand mt-4 inline-flex items-center gap-1 text-sm font-semibold">
                  Manage subscription <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </section>
          ) : null}
        </aside>
      </div>
    </main>
  );
}

function Chip({ href, icon: Icon, children }: { href: string; icon: LucideIcon; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-1 font-medium text-slate-600 hover:border-brand-soft hover:text-brand-ink">
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {children}
    </Link>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  hint,
  href,
  highlight,
}: {
  icon: LucideIcon;
  label: string;
  value: string | null;
  hint?: string;
  href: string;
  highlight?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`group rounded-2xl border bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] ${
        highlight ? "border-brand-soft ring-1 ring-[var(--brand-primary)]" : "border-slate-200"
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-500">{label}</span>
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand-ink" aria-hidden="true">
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
      <p className="mt-3 text-3xl font-bold tabular-nums tracking-tight text-slate-900">
        {value ?? <span className="inline-block h-8 w-16 animate-pulse rounded bg-slate-100 align-middle" />}
      </p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </Link>
  );
}
