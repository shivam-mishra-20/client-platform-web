"use client";

/**
 * Organization settings — an institute's administrators managing their OWN
 * institute: profile, branding, academic setup, sign-up, people, records.
 * The plan and billing live on their own page (Subscription & billing).
 *
 * Laid out as a settings area rather than a strip of tabs: sections grouped by
 * what they are about, each with a one-line explanation, a home that shows
 * where every section stands, and a "how this works" note on each section.
 *
 * Everything goes through /api/org-admin, which acts on the signed-in
 * administrator's organization only and checks each action's permission on
 * the server. The capabilities call below decides only what this screen
 * OFFERS; the server decides what actually happens.
 */

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { ArrowUpRight, Settings } from "lucide-react";
import Protected from "@/components/Protected";
import OrgPageHeader from "@/components/admin/app-management/OrgPageHeader";
import AdminAudit from "@/components/admin/AdminAudit";
import AdminSettings from "@/components/admin/AdminSettings";
import AdminReports from "@/components/admin/AdminReports";
import ProfileTab from "@/components/admin/organization/ProfileTab";
import BrandingTab from "@/components/admin/organization/BrandingTab";
import AcademicTab from "@/components/admin/organization/AcademicTab";
import RegistrationTab from "@/components/admin/organization/RegistrationTab";
import PeopleTab from "@/components/admin/organization/PeopleTab";
import SettingsHome from "@/components/admin/organization/SettingsHome";
import { Notice, SectionHeader, SectionSkeleton } from "@/components/admin/organization/ui";
import { ALL_SECTIONS, GROUPS, HOME, sectionFor, type SectionKey } from "@/components/admin/organization/sections";
import { orgAdmin, type OrgCapabilities, type OrgOverview, type PlanView } from "@/lib/orgAdmin";

const BASE = "/dashboard/admin/app-management/organization";
const SUBSCRIPTION = "/dashboard/admin/app-management/subscription";

/** Older links named sections by their tab keys; they still land in the right place. */
const ALIASES: Record<string, SectionKey> = { overview: "home" };

function OrganizationSettings() {
  const params = useSearchParams();
  const router = useRouter();
  const requested = params?.get("tab") ?? "";
  const initial = (ALIASES[requested] ?? requested) as SectionKey;
  const [section, setSection] = useState<SectionKey>(ALL_SECTIONS.some((s) => s.key === initial) ? initial : "home");
  const [caps, setCaps] = useState<OrgCapabilities | null>(null);
  const [overview, setOverview] = useState<OrgOverview | null>(null);
  const [plan, setPlan] = useState<PlanView | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The plan used to be a tab here; it has its own page now.
  useEffect(() => {
    if (requested === "plan") router.replace(SUBSCRIPTION);
  }, [requested, router]);

  useEffect(() => {
    Promise.all([orgAdmin.capabilities(), orgAdmin.overview()])
      .then(([c, o]) => {
        setCaps(c);
        setOverview(o);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load your organization."));
    // Best-effort: the home's billing card is the only reader.
    orgAdmin.plan().then(setPlan).catch(() => setPlan(null));
  }, []);

  const choose = (next: SectionKey) => {
    setSection(next);
    router.replace(next === "home" ? BASE : `${BASE}?tab=${next}`, { scroll: false });
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const groups = useMemo(
    () => GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !caps || !i.cap || caps[i.cap]) })).filter((g) => g.items.length),
    [caps],
  );

  // A section this administrator cannot see falls back to the home.
  const current = sectionFor(section);
  const allowed = !current.cap || !caps || caps[current.cap];
  const active: SectionKey = allowed ? section : "home";
  const def = sectionFor(active);
  const org = overview?.organization;

  return (
    <main className="mx-auto w-full max-w-7xl p-4 font-poppins sm:p-6 lg:p-8">
      <OrgPageHeader
        title="Organization settings"
        subtitle={
          org
            ? `Everything about ${org.name}: who you are, how your app looks, how people join, and who can do what.`
            : "Who you are, how your app looks, how people join, and who can do what."
        }
        icon={<Settings className="h-6 w-6" />}
        breadcrumbs={[
          { label: "App Management", href: "/dashboard/admin/app-management" },
          { label: "Organization settings", href: active === "home" ? undefined : BASE },
          ...(active === "home" ? [] : [{ label: def.label }]),
        ]}
      />

      {error ? (
        <div className="mb-6">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}

      {org && org.status !== "active" && org.status !== "trialing" ? (
        <div className="mb-6">
          <Notice tone="warn" title={`Your institute is ${org.status}`}>
            Its data can be read and exported, but not changed.
          </Notice>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-8">
        {/* ── Section navigation ─────────────────────────────────────────── */}
        <aside className="lg:sticky lg:top-6 lg:self-start">
          {/* Small screens: one control, no sideways scrolling. */}
          <label className="block lg:hidden">
            <span className="sr-only">Go to section</span>
            <select
              className="field-brand w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 shadow-sm"
              value={active}
              onChange={(e) => {
                const value = e.target.value;
                if (value.startsWith("/")) router.push(value);
                else choose(value as SectionKey);
              }}
            >
              <option value="home">{HOME.label}</option>
              {groups.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.items.map((i) => (
                    <option key={i.label} value={i.key ?? i.href}>
                      {i.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          <nav className="hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-sm lg:block" aria-label="Organization settings">
            <NavItem def={HOME} active={active === "home"} onClick={() => choose("home")} />
            {groups.map((g) => (
              <div key={g.label} className="mt-3">
                <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-400">{g.label}</p>
                {g.items.map((i) =>
                  i.href ? (
                    <Link
                      key={i.label}
                      href={i.href}
                      className="group flex items-start gap-3 rounded-xl px-3 py-2.5 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                    >
                      <i.icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 group-hover:text-brand-ink" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1 text-sm font-medium">
                          {i.label}
                          <ArrowUpRight className="h-3 w-3 text-slate-400" aria-hidden="true" />
                        </span>
                        <span className="block truncate text-xs text-slate-400">{i.blurb}</span>
                      </span>
                    </Link>
                  ) : (
                    <NavItem key={i.label} def={i} active={active === i.key} onClick={() => i.key && choose(i.key)} />
                  ),
                )}
              </div>
            ))}
          </nav>
        </aside>

        {/* ── The section ────────────────────────────────────────────────── */}
        <div className="min-w-0">
          <SectionHeader
            icon={<def.icon className="h-5 w-5" />}
            title={def.label}
            description={def.description}
            help={def.help ? { points: def.help } : undefined}
          />
          {!caps ? (
            <SectionSkeleton rows={3} />
          ) : active === "home" ? (
            <SettingsHome overview={overview} plan={plan} caps={caps} onOpen={choose} />
          ) : active === "profile" ? (
            <ProfileTab editable={caps.profile} />
          ) : active === "branding" ? (
            <BrandingTab editable={caps.branding} />
          ) : active === "academic" ? (
            <AcademicTab editable={caps.configuration} />
          ) : active === "registration" ? (
            <RegistrationTab editable={caps.registration} />
          ) : active === "people" ? (
            <PeopleTab canInvite={caps.invite} />
          ) : active === "history" ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-2 shadow-sm sm:p-4">
              <AdminAudit />
            </div>
          ) : active === "settings" ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <AdminSettings />
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-2 shadow-sm sm:p-4">
              <AdminReports />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function NavItem({ def, active, onClick }: { def: (typeof ALL_SECTIONS)[number]; active: boolean; onClick: () => void }) {
  const Icon = def.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`group relative flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] ${
        active ? "bg-brand-soft text-brand-ink" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
      }`}
    >
      {active ? <span aria-hidden="true" className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-[var(--brand-primary)]" /> : null}
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? "" : "text-slate-400 group-hover:text-brand-ink"}`} aria-hidden="true" />
      <span className="min-w-0">
        <span className={`block text-sm ${active ? "font-semibold" : "font-medium"}`}>{def.label}</span>
        <span className={`block truncate text-xs ${active ? "opacity-80" : "text-slate-400"}`}>{def.blurb}</span>
      </span>
    </button>
  );
}

export default function OrganizationPage() {
  return (
    <Protected requiredRole="admin">
      <React.Suspense fallback={<p className="p-6 text-sm text-slate-500">Loading…</p>}>
        <OrganizationSettings />
      </React.Suspense>
    </Protected>
  );
}
