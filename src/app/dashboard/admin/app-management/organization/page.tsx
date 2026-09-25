"use client";

/**
 * Organization settings — an institute's administrators managing their OWN
 * institute: profile, branding, academic structure, registration, people,
 * plan, history, stored settings and reports.
 *
 * Everything here goes through /api/org-admin, which acts on the signed-in
 * administrator's organization only and checks each action's permission on
 * the server. The capabilities call below decides only what this screen
 * OFFERS; the server decides what actually happens.
 */

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import Protected from "@/components/Protected";
import DashboardHeader from "@/components/ui/dashboard-header";
import AdminAudit from "@/components/admin/AdminAudit";
import AdminSettings from "@/components/admin/AdminSettings";
import AdminReports from "@/components/admin/AdminReports";
import ProfileTab from "@/components/admin/organization/ProfileTab";
import BrandingTab from "@/components/admin/organization/BrandingTab";
import AcademicTab from "@/components/admin/organization/AcademicTab";
import RegistrationTab from "@/components/admin/organization/RegistrationTab";
import PeopleTab from "@/components/admin/organization/PeopleTab";
import PlanTab from "@/components/admin/organization/PlanTab";
import { Notice } from "@/components/admin/organization/ui";
import { orgAdmin, type OrgCapabilities } from "@/lib/orgAdmin";

const TABS = [
  { key: "profile", label: "Profile" },
  { key: "branding", label: "Branding & app" },
  { key: "academic", label: "Academic" },
  { key: "registration", label: "Registration" },
  { key: "people", label: "People & access" },
  { key: "plan", label: "Plan & modules" },
  { key: "history", label: "History" },
  { key: "settings", label: "Stored settings" },
  { key: "reports", label: "Exam reports" },
] as const;
type Tab = (typeof TABS)[number]["key"];

function OrganizationSettings() {
  const params = useSearchParams();
  const router = useRouter();
  const requested = params?.get("tab") as Tab | null;
  const [tab, setTab] = useState<Tab>(TABS.some((t) => t.key === requested) ? (requested as Tab) : "profile");
  const [caps, setCaps] = useState<OrgCapabilities | null>(null);
  const [org, setOrg] = useState<{ name: string; slug: string; status: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([orgAdmin.capabilities(), orgAdmin.overview()])
      .then(([c, o]) => {
        setCaps(c);
        setOrg(o.organization);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load your organization."));
  }, []);

  const choose = (next: Tab) => {
    setTab(next);
    router.replace(`/dashboard/admin/app-management/organization?tab=${next}`, { scroll: false });
  };

  const visibleTabs = TABS.filter((t) => {
    if (!caps) return true;
    if (t.key === "history") return caps.audit;
    if (t.key === "settings") return caps.settings;
    return true;
  });

  return (
    <main className="p-4 lg:p-6 font-poppins">
      <DashboardHeader
        title={org ? org.name : "Organization"}
        subtitle="Your institute's details, app, academic structure and access."
        breadcrumbs={[
          { label: "Dashboard", href: "/dashboard/admin" },
          { label: "App Management", href: "/dashboard/admin/app-management" },
          { label: "Organization" },
        ]}
      />

      {error ? (
        <div className="mt-6">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}

      {org && org.status !== "active" && org.status !== "trialing" ? (
        <div className="mt-6">
          <Notice tone="warn">
            Your institute is {org.status}. Its data can be read and exported, but not changed.
          </Notice>
        </div>
      ) : null}

      <nav className="mt-6 flex gap-1 overflow-x-auto border-b border-slate-200" aria-label="Organization settings">
        {visibleTabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => choose(t.key)}
            className={`whitespace-nowrap px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
              tab === t.key ? "border-emerald-600 text-emerald-700" : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {t.label}
          </button>
        ))}
        <Link
          href="/dashboard/admin/app-management/parent-requests"
          className="whitespace-nowrap px-4 py-2 text-sm font-medium border-b-2 border-transparent -mb-px text-slate-500 hover:text-slate-800"
        >
          Parent requests →
        </Link>
      </nav>

      <div className="mt-6">
        {!caps ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : tab === "profile" ? (
          <ProfileTab editable={caps.profile} />
        ) : tab === "branding" ? (
          <BrandingTab editable={caps.branding} />
        ) : tab === "academic" ? (
          <AcademicTab editable={caps.configuration} />
        ) : tab === "registration" ? (
          <RegistrationTab editable={caps.registration} />
        ) : tab === "people" ? (
          <PeopleTab canInvite={caps.invite} />
        ) : tab === "plan" ? (
          <PlanTab />
        ) : tab === "history" ? (
          <AdminAudit />
        ) : tab === "settings" ? (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
            <AdminSettings />
          </div>
        ) : (
          <AdminReports />
        )}
      </div>
    </main>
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
