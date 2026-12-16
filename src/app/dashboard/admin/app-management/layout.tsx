"use client";
import React, { useState } from "react";
import { usePathname } from "next/navigation";
import AppSidebar from "@/components/admin/app-management/AppSidebar";
import { gateForHref } from "@/lib/tenant/registry";
import { GatedScreen, ReadOnlyNotice } from "@/lib/tenant/guards";
import { useSession } from "@/lib/useSession";
import { useBrand } from "@/lib/useBrand";
import { useTenant } from "@/lib/tenant/context";
import BrandMark from "@/components/brand/BrandMark";
import { APP_MANAGEMENT } from "@/lib/experience";

/**
 * Screens that exist for the legacy experience but not for an organization:
 * the Firebase sync and the biometric attendance integration belong to the
 * legacy data owner (the server answers every other organization with
 * FEATURE_NOT_AVAILABLE), and Public Learning is the platform's own catalogue.
 * An organization's administrator who arrives at one by URL is told so,
 * rather than shown a screen whose every request fails.
 */
function organizationUnavailable(pathname: string, platformOwned: boolean): string | null {
  if (pathname.startsWith(`${APP_MANAGEMENT}/sync`) || pathname.startsWith(`${APP_MANAGEMENT}/attendance`)) {
    return "This integration isn't available for your organization.";
  }
  if (pathname.startsWith(`${APP_MANAGEMENT}/public-tests`) && !platformOwned) {
    return "Public Learning is managed by the platform, not by individual institutes.";
  }
  return null;
}

/**
 * The reverse, for a LEGACY administrator: the Institute pages manage an
 * organization through the organization system's API, which the legacy system
 * does not have. They are not in the legacy sidebar; this covers a typed URL.
 */
function legacyUnavailable(pathname: string): string | null {
  if (
    pathname.startsWith(`${APP_MANAGEMENT}/organization`) ||
    pathname.startsWith(`${APP_MANAGEMENT}/subscription`) ||
    pathname.startsWith(`${APP_MANAGEMENT}/design-studio`) ||
    pathname.startsWith(`${APP_MANAGEMENT}/parent-requests`)
  ) {
    return "Institute settings are part of the organization system and aren't available for this account.";
  }
  return null;
}

export default function AppManagementLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pathname = usePathname() ?? "";
  const session = useSession();
  const brand = useBrand();
  const tenant = useTenant();
  const isOrganization = session.source === "console";
  const platformOwned = Boolean(
    (tenant.context?.organization as { isPlatformOwned?: boolean } | null | undefined)?.isPlatformOwned,
  );
  const unavailable = !session.ready
    ? null
    : isOrganization
      ? organizationUnavailable(pathname, platformOwned)
      : legacyUnavailable(pathname);

  return (
    <div
      className={isOrganization ? "min-h-screen" : "min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100"}
      // An institute's workspace is washed in its own tint, fading to neutral —
      // its colour without competing with the content.
      style={isOrganization ? { background: "linear-gradient(180deg, var(--brand-tint) 0px, #f8fafc 480px)" } : undefined}
    >
      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 lg:hidden transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Layout wrapper */}
      <div className="flex min-h-screen">
        {/* Sidebar - Fixed on desktop, slide-in on mobile */}
        <aside
          className={`
            fixed lg:sticky top-0 left-0 h-screen z-50 flex-shrink-0
            transform transition-transform duration-300 ease-in-out
            ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
          `}
        >
          <AppSidebar onClose={() => setSidebarOpen(false)} />
        </aside>

        {/* Main content wrapper */}
        <div className="flex-1 flex flex-col min-h-screen w-full">
          {/* Mobile Top Bar - Sticky, not fixed */}
          <header className="sticky top-0 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 z-30 flex items-center px-4 lg:hidden shadow-sm">
            <button
              onClick={() => setSidebarOpen(true)}
              className={
                isOrganization
                  ? "p-2 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors border border-slate-200"
                  : "p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 transition-colors border border-emerald-200"
              }
              aria-label="Open sidebar"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className={isOrganization ? "h-5 w-5 text-slate-600" : "h-5 w-5 text-emerald-600"} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            {isOrganization ? (
              <div className="ml-3 flex min-w-0 items-center gap-2">
                <BrandMark name={brand.name} logoUrl={brand.logoUrl} isOrganization={brand.isOrganization} size={28} />
                <span className="truncate font-semibold text-slate-800 text-sm">{brand.name}</span>
              </div>
            ) : (
              <div className="ml-3 flex items-center gap-2">
                <div className="w-7 h-7 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-lg flex items-center justify-center shadow-sm">
                  <span className="text-white text-[10px] font-bold">AM</span>
                </div>
                <span className="font-semibold text-slate-800 text-sm">App Management</span>
              </div>
            )}
          </header>

          {/* Main content */}
          <main className="flex-1">
            {/* ── The destination, not just the link ─────────────────────────
                The sidebar already hides what this organization or this role
                cannot reach. This gate is for the ways people arrive without
                clicking a link: a bookmark, a shared URL, a typed path, or a
                deep link in an email sent before the plan changed. A blank
                screen at a real URL reads as a broken product; an explanation
                that distinguishes "not in your plan" from "not in your role"
                tells the person which of two very different things to do. */}
            {unavailable ? (
              <div className="p-6 lg:p-8">
                <div className="max-w-xl rounded-2xl bg-white p-6 ring-1 ring-slate-200" data-testid="not-available">
                  <h1 className="text-lg font-semibold text-slate-900">Not available</h1>
                  <p className="mt-2 text-sm text-slate-600">{unavailable}</p>
                </div>
              </div>
            ) : (
              <GatedScreen gate={gateForHref(pathname)}>
                <div className="px-4 pt-4 lg:px-6">
                  <ReadOnlyNotice />
                </div>
                {children}
              </GatedScreen>
            )}
          </main>
        </div>
      </div>

      {/* Global styles */}
      <style jsx global>{`
        /* Thin scrollbar for content */
        ::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }

        ::-webkit-scrollbar-track {
          background: transparent;
        }

        ::-webkit-scrollbar-thumb {
          background: rgba(0, 0, 0, 0.1);
          border-radius: 3px;
        }

        ::-webkit-scrollbar-thumb:hover {
          background: rgba(0, 0, 0, 0.2);
        }
      `}</style>
    </div>
  );
}
