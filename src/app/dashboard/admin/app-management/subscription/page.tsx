"use client";

/**
 * Subscription & billing — the institute's plan, plans it can move to, its
 * orders, invoices and payments. Only for an organization's administrators;
 * the layout tells a legacy session this page is not theirs.
 */

import React from "react";
import { CreditCard } from "lucide-react";
import Protected from "@/components/Protected";
import OrgPageHeader from "@/components/admin/app-management/OrgPageHeader";
import SubscriptionCenter from "@/components/admin/subscription/SubscriptionCenter";
import { SectionSkeleton } from "@/components/admin/organization/ui";

export default function SubscriptionPage() {
  return (
    <Protected requiredRole="admin">
      <main className="mx-auto w-full max-w-7xl p-4 font-poppins sm:p-6 lg:p-8">
        <OrgPageHeader
          title="Subscription & billing"
          subtitle="Your plan and what it includes, plans you can move to, and your invoices and payments."
          icon={<CreditCard className="h-6 w-6" />}
          breadcrumbs={[
            { label: "App Management", href: "/dashboard/admin/app-management" },
            { label: "Subscription & billing" },
          ]}
        />
        <React.Suspense fallback={<SectionSkeleton rows={2} />}>
          <SubscriptionCenter />
        </React.Suspense>
      </main>
    </Protected>
  );
}
