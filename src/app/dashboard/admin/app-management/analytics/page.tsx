"use client";

import AppPage from "@/components/admin/app-management/AppPage";
import AdminAnalytics from "@/components/admin/AdminAnalytics";

export default function Page() {
  return (
    <AppPage title="Analytics" subtitle="How your classes and exams are performing">
      <AdminAnalytics />
    </AppPage>
  );
}
