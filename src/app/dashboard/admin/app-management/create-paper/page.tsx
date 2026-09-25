"use client";

import AppPage from "@/components/admin/app-management/AppPage";
import CreatePaperFlow from "@/components/teacher/CreatePaperFlow";

export default function Page() {
  return (
    <AppPage title="Create paper" subtitle="Build a printable question paper from your question bank">
      <CreatePaperFlow />
    </AppPage>
  );
}
