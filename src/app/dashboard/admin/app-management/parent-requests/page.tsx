"use client";

import React from "react";
import Protected from "@/components/Protected";
import DashboardHeader from "@/components/ui/dashboard-header";
import ParentRequests from "@/components/admin/ParentRequests";

export default function ParentRequestsPage() {
  return (
    <Protected requiredRole="admin">
      <main className="p-4 lg:p-6 font-poppins">
        <DashboardHeader
          title="Parent requests"
          subtitle="Confirm, reject or remove the links between parents and their children."
          breadcrumbs={[
            { label: "Dashboard", href: "/dashboard/admin" },
            { label: "App Management", href: "/dashboard/admin/app-management" },
            { label: "Parent requests" },
          ]}
        />
        <div className="mt-6">
          <ParentRequests mode="full" />
        </div>
      </main>
    </Protected>
  );
}
