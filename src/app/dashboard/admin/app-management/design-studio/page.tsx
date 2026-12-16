"use client";

/**
 * Design Studio — choose and customise how the institute's mobile app looks,
 * then submit it to the platform team for approval. See
 * components/admin/design-studio/DesignStudio.tsx for the lifecycle; the
 * server (/api/org-admin/app-design) acts on the signed-in administrator's
 * own organization only.
 */

import React from "react";
import Protected from "@/components/Protected";
import DashboardHeader from "@/components/ui/dashboard-header";
import DesignStudio from "@/components/admin/design-studio/DesignStudio";

export default function DesignStudioPage() {
  return (
    <Protected requiredRole="admin">
      <main className="p-4 lg:p-6 font-poppins">
        <DashboardHeader
          title="Design Studio"
          subtitle="Choose how your institute's mobile app looks, then send it to the platform team for approval."
          breadcrumbs={[
            { label: "Dashboard", href: "/dashboard/admin" },
            { label: "App Management", href: "/dashboard/admin/app-management" },
            { label: "Design Studio" },
          ]}
        />
        <DesignStudio />
      </main>
    </Protected>
  );
}
