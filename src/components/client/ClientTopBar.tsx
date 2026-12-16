"use client";

/**
 * The organization application's top bar — for an organization's teachers,
 * students and parents.
 *
 * Everything on it comes from the signed-in account's organization: logo (or
 * initials on its own colours), name, tagline and the modules and permissions
 * that decide which destinations exist. Nothing from the legacy screens'
 * identity, and no platform tools. Administrators never see it: their whole
 * application is App Management, which has its own frame.
 */

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import BrandMark from "../brand/BrandMark";
import { useBrand } from "@/lib/useBrand";
import { useSession } from "@/lib/useSession";
import { useTenant } from "@/lib/tenant/context";
import { visible } from "@/lib/tenant/access";
import { gateForHref } from "@/lib/tenant/registry";
import { APP_MANAGEMENT, roleMenu } from "@/lib/experience";
import { signOut } from "@/lib/auth";

const ICONS: Record<string, string> = {
  home: "m2.25 12 8.954-8.955a1.126 1.126 0 0 1 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75",
  dashboard: "M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6Zm0 9.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6Zm0 9.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z",
  users: "M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z",
  "document-text": "M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z",
  question: "M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 5.25h.008v.008H12v-.008Z",
  sparkles: "M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z",
  upload: "M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M12 3v13.5m0 0 4.5-4.5M12 16.5 7.5 12",
  clipboard: "M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 0 0 2.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 0 0-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-.1-.664m-5.8 0A2.251 2.251 0 0 1 13.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25",
  "chart-bar": "M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z",
  calendar: "M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5",
  "check-circle": "M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  "academic-cap": "M4.26 10.147a60.436 60.436 0 0 0-.491 6.347A48.627 48.627 0 0 0 12 20.904a48.627 48.627 0 0 0 8.232-4.41 60.46 60.46 0 0 0-.491-6.347m-15.482 0a50.57 50.57 0 0 0-2.658-.813A59.905 59.905 0 0 1 12 3.493a59.902 59.902 0 0 1 10.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.697 50.697 0 0 1 12 13.489a50.702 50.702 0 0 1 7.74-3.342",
};

function Icon({ name }: { name: string }) {
  const d = ICONS[name];
  if (!d) return null;
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} className="h-4 w-4" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
  );
}

const ROLE_LABEL: Record<string, string> = { teacher: "Teacher", student: "Student", parent: "Parent", admin: "Administrator" };

export default function ClientTopBar() {
  const pathname = usePathname() ?? "";
  const search = useSearchParams();
  const session = useSession();
  const tenant = useTenant();
  const brand = useBrand();
  const [open, setOpen] = useState(false);

  const items = useMemo(
    () =>
      visible(
        tenant.context,
        roleMenu(session.role, session.authed).map((item) => ({ ...item, ...(gateForHref(item.href) ?? {}) })),
      ),
    [tenant.context, session.role, session.authed],
  );

  // App Management is the administrator's whole application, with its own
  // frame; and an administrator never lands anywhere else.
  if (pathname.startsWith(APP_MANAGEMENT) || session.role === "admin") return null;

  const isActive = (href: string) => {
    const [base, query] = href.split("?");
    if (pathname !== base) return false;
    const tab = query ? new URLSearchParams(query).get("tab") : null;
    const current = search?.get("tab");
    if (!tab) return !current || current === "dashboard" || base === "/dashboard/parent" || base === "/dashboard/teacher/reviews";
    return current === tab;
  };

  const initials = (session.name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  return (
    <nav className="sticky top-0 z-50 border-b border-slate-200 bg-white/90 backdrop-blur" data-testid="client-topbar">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-4 px-4 sm:px-6">
        <Link href="/dashboard" className="flex min-w-0 items-center gap-3" aria-label={`${brand.name} home`}>
          <BrandMark name={brand.name} logoUrl={brand.logoUrl} isOrganization={brand.isOrganization} size={38} />
          <span className="hidden min-w-0 leading-tight sm:block">
            <span className="block truncate text-sm font-semibold text-slate-900" data-testid="brand-name">
              {brand.name}
            </span>
            {brand.tagline ? <span className="hidden truncate text-xs text-slate-500 xl:block">{brand.tagline}</span> : null}
          </span>
        </Link>

        <div className="ml-2 hidden min-w-0 flex-1 items-center gap-0.5 overflow-x-auto md:flex" data-testid="client-nav">
          {items.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                  active ? "" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
                style={active ? { background: "var(--brand-primary-soft)", color: "var(--brand-primary)" } : undefined}
              >
                <Icon name={item.icon} />
                {item.label}
              </Link>
            );
          })}
        </div>

        <div className="ml-auto hidden items-center gap-3 md:flex">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold"
              style={{ background: "var(--brand-primary-soft)", color: "var(--brand-primary)" }}
              aria-hidden="true"
            >
              {initials || "•"}
            </span>
            <span className="hidden leading-tight 2xl:block">
              <span className="block max-w-[10rem] truncate text-sm font-medium text-slate-800">{session.name}</span>
              <span className="block text-xs text-slate-500">{ROLE_LABEL[session.role ?? ""] ?? ""}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => signOut()}
            className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-slate-900"
            data-testid="sign-out"
          >
            Sign out
          </button>
        </div>

        <button
          type="button"
          className="ml-auto flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 md:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-label="Menu"
          aria-expanded={open}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-6 w-6" aria-hidden="true">
            <path strokeLinecap="round" d={open ? "M6 18 18 6M6 6l12 12" : "M4 7h16M4 12h16M4 17h16"} />
          </svg>
        </button>
      </div>

      {open ? (
        <div className="border-t border-slate-200 bg-white md:hidden">
          <div className="space-y-1 px-4 py-3">
            {items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Icon name={item.icon} />
                {item.label}
              </Link>
            ))}
            <button
              type="button"
              onClick={() => signOut()}
              className="mt-2 w-full rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-slate-700 ring-1 ring-slate-200"
            >
              Sign out
            </button>
          </div>
        </div>
      ) : null}
    </nav>
  );
}
