"use client";

import AppPage from "@/components/admin/app-management/AppPage";
import SmartQuestionImport from "@/components/teacher/SmartQuestionImport";

export default function Page() {
  return (
    <AppPage title="Smart import" subtitle="Import questions from documents into your question bank">
      <SmartQuestionImport />
    </AppPage>
  );
}
