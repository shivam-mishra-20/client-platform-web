"use client";

import AppPage from "@/components/admin/app-management/AppPage";
import AdminExams from "@/components/admin/AdminExams";

export default function Page() {
  return (
    <AppPage title="Exams" subtitle="Create, schedule and publish exams for your classes">
      <AdminExams />
    </AppPage>
  );
}
