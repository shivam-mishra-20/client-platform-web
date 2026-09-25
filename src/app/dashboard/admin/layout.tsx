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
 * This is navigation. Authorization stays on the server, which refuses those
 * tools to organizations that do not own them whatever the browser asks for.
 */

import React, { Suspense, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import AuthLoading from "@/components/AuthLoading";
import { useSession } from "@/lib/useSession";
import { APP_MANAGEMENT, consoleAdminPath } from "@/lib/experience";

function AdminGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const search = useSearchParams();
  const router = useRouter();
  const session = useSession();

  const inAppManagement = pathname === APP_MANAGEMENT || pathname.startsWith(`${APP_MANAGEMENT}/`);
  const redirect = session.ready && session.authed && session.source === "console" && !inAppManagement;

  useEffect(() => {
    if (redirect) router.replace(consoleAdminPath(pathname, search));
  }, [redirect, pathname, search, router]);

  if (inAppManagement) return <>{children}</>;
  if (!session.ready || redirect) return <AuthLoading message="Opening App Management…" />;
  return <>{children}</>;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AuthLoading />}>
      <AdminGuard>{children}</AdminGuard>
    </Suspense>
  );
}
