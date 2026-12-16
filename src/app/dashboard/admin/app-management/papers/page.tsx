"use client";

import AppPage from "@/components/admin/app-management/AppPage";
import AdminPapers from "@/components/admin/AdminPapers";

export default function Page() {
  return (
    <AppPage title="Question papers" subtitle="Papers created by your institute">
      <AdminPapers />
    </AppPage>
  );
}
