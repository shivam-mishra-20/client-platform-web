"use client";

/**
 * Every address under /dashboard is for a signed-in account — checked HERE,
 * once, for all of them.
 *
 * Most screens guard themselves (`Protected`), but a dozen never did — App
 * Management's attendance, EOD, schedule and leaves, the exam builders, the
 * biometric attendance page, the placeholders — and App Management's frame
 * (its sidebar, "App Mgmt", "Back to Main Admin") rendered before any page
 * could object. So a signed-out visitor who typed or bookmarked one of those
 * addresses was shown administrator navigation and an empty tool, and the
 * server-rendered HTML carried it too.
 *
 * Signed out, nothing below this layout renders — not for a frame, not in the
 * HTML — and the visitor is sent to the sign-in, which says why. Signed in, it
 * steps aside: which screens an account may use is decided by the layouts and
 * pages below it, and authorization by the server.
 */

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import AuthLoading from "@/components/AuthLoading";
import { useSession } from "@/lib/useSession";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const session = useSession();
  const signedOut = session.ready && !session.authed;

  useEffect(() => {
    if (signedOut) router.replace("/login?reason=signin");
  }, [signedOut, router]);

  if (!session.ready || signedOut) {
    return <AuthLoading message={signedOut ? "Taking you to sign in…" : "Checking your session…"} />;
  }
  return <>{children}</>;
}
