"use client";

import AppPage from "@/components/admin/app-management/AppPage";
import AdminGuidance from "@/components/admin/AdminGuidance";

export default function Page() {
  return (
    <AppPage title="AI guidance" subtitle="Guidance the AI question tools follow for your institute">
      <AdminGuidance />
    </AppPage>
  );
}
