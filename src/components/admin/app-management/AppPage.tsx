"use client";

import React from "react";
import Protected from "@/components/Protected";
import DashboardHeader from "@/components/ui/dashboard-header";
import { APP_MANAGEMENT } from "@/lib/experience";

/**
 * The frame for an App Management page that hosts one of the academic tools
 * the old admin panel used to hold (exams, question bank, papers, …). The tool
 * itself is the same component the old panel rendered — nothing about it
 * changes — it simply lives here now, inside the administrator's application.
 */
export default function AppPage({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <Protected requiredRole="admin">
      <main className="min-h-screen p-4 pt-5 font-poppins sm:p-6 lg:p-8 lg:pt-6">
        <DashboardHeader
          title={title}
          subtitle={subtitle}
          breadcrumbs={[{ label: "App Management", href: APP_MANAGEMENT }, { label: title }]}
        />
        {children}
      </main>
    </Protected>
  );
}
