"use client";

/**
 * The old admin panel is the LEGACY experience's. An organization's
 * administrator works only in App Management — so for them, every address
 * under /dashboard/admin that is not App Management is translated to its App
 * Management equivalent (lib/experience.ts `consoleAdminPath`): a bookmark to
 * `?tab=exams`, a component that still links to `/dashboard/admin/exams/<id>/build`,
 * a typed URL. Platform and legacy-only tools (EPUB automation, QuestMl ingest,
 * biometric attendance) have no equivalent and land on App Management's
 * overview.
 *
 * Everything here is an ADMINISTRATOR's, in either experience. A teacher,
 * student or parent who arrives by address goes to their own home instead —
 * before any of it renders. Several of these screens (App Management's EOD,
 * schedule, leaves and attendance tools) have no guard of their own, and
 * without this a teacher who typed the address was shown the administrator's
 * sidebar and tool.
 *
 * This is navigation. Authorization stays on the server, which refuses those
 * tools to organizations that do not own them whatever the browser asks for.
 */

import React, { Suspense, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import AuthLoading from "@/components/AuthLoading";
import { useSession } from "@/lib/useSession";
import { APP_MANAGEMENT, consoleAdminPath, homeForSource } from "@/lib/experience";

function AdminGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const search = useSearchParams();
  const router = useRouter();
  const session = useSession();

  const inAppManagement = pathname === APP_MANAGEMENT || pathname.startsWith(`${APP_MANAGEMENT}/`);
  // A stored account with no role yet is left to the page's own check
  // (`Protected` asks the server), rather than guessed at.
  const notAdmin = session.ready && session.authed && session.role !== null && session.role !== "admin";
  const translate = session.ready && session.authed && !notAdmin && session.source === "console" && !inAppManagement;
  const destination = notAdmin
    ? homeForSource(session.role, session.source)
    : translate
      ? consoleAdminPath(pathname, search)
      : null;

  useEffect(() => {
    if (destination) router.replace(destination);
  }, [destination, router]);

  if (!session.ready || destination) {
    const message = notAdmin ? "Opening your dashboard…" : translate ? "Opening App Management…" : "Checking your session…";
    return <AuthLoading message={message} />;
  }
  return <>{children}</>;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AuthLoading />}>
      <AdminGuard>{children}</AdminGuard>
    </Suspense>
  );
}
