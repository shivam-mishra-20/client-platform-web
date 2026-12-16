"use client";

/**
 * The header of an institute administrator's screen: where you are, what the
 * screen is for, and its main actions — in the institute's own colours.
 */

import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

export default function OrgPageHeader({
  title,
  subtitle,
  icon,
  actions,
  breadcrumbs,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  breadcrumbs?: { label: string; href?: string }[];
}) {
  return (
    <header className="mb-6">
      {breadcrumbs?.length ? (
        <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1 text-xs text-slate-500">
          {breadcrumbs.map((crumb, i) => (
            <React.Fragment key={`${crumb.label}-${i}`}>
              {i > 0 ? <ChevronRight className="h-3 w-3 text-slate-400" aria-hidden="true" /> : null}
              {crumb.href ? (
                <Link href={crumb.href} className="hover:text-slate-800 hover:underline">
                  {crumb.label}
                </Link>
              ) : (
                <span className="font-medium text-slate-700" aria-current="page">
                  {crumb.label}
                </span>
              )}
            </React.Fragment>
          ))}
        </nav>
      ) : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          {icon ? (
            <span
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-sm"
              style={{ background: "linear-gradient(135deg, var(--brand-primary), var(--brand-secondary))", color: "var(--brand-on-primary)" }}
            >
              {icon}
            </span>
          ) : null}
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold tracking-tight text-slate-900 sm:text-[28px]">{title}</h1>
            {subtitle ? <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-500">{subtitle}</p> : null}
          </div>
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}
