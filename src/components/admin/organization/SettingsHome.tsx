"use client";

/**
 * Settings home: every section of the institute's settings as a card that
 * says what it is for and where it stands right now — so an administrator
 * can see what is done and what is left without opening each one.
 */

import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, CircleDashed } from "lucide-react";
import type { OrgCapabilities, OrgOverview, PlanView } from "@/lib/orgAdmin";
import { GROUPS, type SectionDef, type SectionKey } from "./sections";

const POLICY: Record<string, string> = {
  invite: "By invitation only",
  approval: "Open, with approval",
  open: "Open sign-up",
};
const STATUS: Record<string, string> = {
  trialing: "Free trial",
  active: "Active",
  past_due: "Payment overdue",
  suspended: "On hold",
  cancelled: "Cancelled",
  expired: "Expired",
};

type Line = { text: string; done?: boolean };

const count = (n: number | null | undefined, noun: string) =>
  n === null || n === undefined ? `— ${noun}s` : `${n.toLocaleString("en-IN")} ${noun}${n === 1 ? "" : "s"}`;

function statusFor(item: SectionDef, overview: OrgOverview | null, plan: PlanView | null): Line | null {
  const setup = overview?.setup;
  const counts = overview?.counts;
  switch (item.key ?? item.href) {
    case "profile":
      return setup ? { text: `${setup.profile.filled} of ${setup.profile.total} details filled in`, done: setup.profile.filled >= 4 } : null;
    case "branding":
      return setup
        ? {
            text: [setup.branding.logo ? "Logo added" : "No logo yet", setup.branding.colors ? "colours set" : "default colours"].join(" · "),
            done: setup.branding.logo && setup.branding.colors,
          }
        : null;
    case "academic":
      return setup?.academic
        ? {
            text: setup.academic.customized
              ? `${setup.academic.classLevels} classes · ${setup.academic.subjects} subjects · ${setup.academic.rooms} rooms`
              : "Using the platform's default classes and subjects",
            done: setup.academic.customized,
          }
        : null;
    case "registration":
      return setup ? { text: POLICY[setup.registrationPolicy] ?? setup.registrationPolicy, done: true } : null;
    case "people":
      return counts
        ? {
            text: [count(counts.admins, "admin"), count(counts.teachers, "teacher"), count(counts.students, "student")].join(" · "),
            done: (counts.teachers ?? 0) > 0,
          }
        : null;
    case "/dashboard/admin/app-management/parent-requests":
      return counts?.pendingParentLinks !== undefined && counts.pendingParentLinks !== null
        ? { text: counts.pendingParentLinks ? `${counts.pendingParentLinks} waiting for you` : "Nothing waiting", done: !counts.pendingParentLinks }
        : null;
    case "/dashboard/admin/app-management/subscription": {
      const b = plan?.billing;
      if (!b) return null;
      if (b.platformOwned) return { text: "Run by the platform — nothing to pay", done: true };
      return b.status
        ? { text: `${b.plan?.name ?? "Plan"} · ${STATUS[b.status] ?? b.status}${b.cancelAtPeriodEnd ? " · ends soon" : ""}`, done: b.status === "active" }
        : { text: "No plan yet — start a free trial", done: false };
    }
    default:
      return null;
  }
}

export default function SettingsHome({
  overview,
  plan,
  caps,
  onOpen,
}: {
  overview: OrgOverview | null;
  plan: PlanView | null;
  caps: OrgCapabilities;
  onOpen: (key: SectionKey) => void;
}) {
  return (
    <div className="space-y-8">
      {GROUPS.map((group) => {
        const items = group.items.filter((i) => !i.cap || caps[i.cap]);
        if (!items.length) return null;
        return (
          <section key={group.label}>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">{group.label}</h2>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((item) => {
                const Icon = item.icon;
                const line = statusFor(item, overview, plan);
                const body = (
                  <>
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink" aria-hidden="true">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{item.label}</p>
                        <p className="mt-0.5 text-sm text-slate-500">{item.blurb}</p>
                      </div>
                    </div>
                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                      {line ? (
                        <span className={`flex min-w-0 items-center gap-1.5 text-xs ${line.done ? "text-slate-600" : "text-amber-700"}`}>
                          {line.done ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                          ) : (
                            <CircleDashed className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span className="truncate">{line.text}</span>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">&nbsp;</span>
                      )}
                      <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-ink" aria-hidden="true" />
                    </div>
                  </>
                );
                const cls =
                  "group block h-full rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-brand-soft hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]";
                return (
                  <li key={item.label}>
                    {item.href ? (
                      <Link href={item.href} className={cls}>
                        {body}
                      </Link>
                    ) : (
                      <button type="button" className={`${cls} w-full`} onClick={() => item.key && onOpen(item.key)}>
                        {body}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
