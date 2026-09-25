"use client";

import AppPage from "@/components/admin/app-management/AppPage";
import AdminQuestionBank from "@/components/admin/AdminQuestionBank";

export default function Page() {
  return (
    <AppPage title="Question bank" subtitle="Every question your institute has written or imported">
      <AdminQuestionBank />
    </AppPage>
  );
}
