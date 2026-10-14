"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getUser, homeFor } from "@/lib/auth";
import AuthLoading from "@/components/AuthLoading";

/**
 * The generic schedule address. It used to render "Coming soon." while real
 * timetables existed for students and teachers; it now sends each role to its
 * own (admins to the schedule they manage, anyone else home).
 */
const SCHEDULE_FOR: Record<string, string> = {
  student: "/dashboard/student/schedule",
  teacher: "/dashboard/teacher/schedule",
  admin: "/dashboard/admin/app-management/schedule",
};

export default function SchedulePage() {
  const router = useRouter();
  useEffect(() => {
    const role = getUser()?.role;
    router.replace((role && SCHEDULE_FOR[role]) || homeFor(role));
  }, [router]);
  return <AuthLoading />;
}
