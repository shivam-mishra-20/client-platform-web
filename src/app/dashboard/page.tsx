"use client";

/**
 * Where every sign-in lands: confirm the session, then send the account to its
 * experience.
 *
 *   organization administrator   → App Management (the only admin area)
 *   organization teacher/student → their dashboard, in the organization shell
 *   organization parent          → the parent dashboard
 *   legacy account               → the screens it has always had
 *   nothing to use here          → an explanation (learner, no institute,
 *                                  institute closing)
 */

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchMe, getToken, homeFor, setUser, signOut, type User } from "../../lib/auth";
import { getAccountSource } from "../../lib/session";
import { unavailableReasonFor } from "../../lib/experience";
import AuthLoading from "../../components/AuthLoading";

export default function DashboardIndex() {
  const router = useRouter();
  const [message, setMessage] = useState("Signing you in…");

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    const source = getAccountSource();
    let cancelled = false;
    fetchMe()
      .then((me: unknown) => {
        if (cancelled) return;
        if (!me || typeof me !== "object") {
          signOut();
          return;
        }
        const user = me as User;
        setUser(user);
        if (source === "console" && user.accountType === "PUBLIC_LEARNER") {
          router.replace("/account-unavailable?reason=learner");
          return;
        }
        setMessage("Opening your dashboard…");
        router.replace(homeFor(user.role, source));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const code = (err as { data?: { code?: string } })?.data?.code ?? null;
        const reason = unavailableReasonFor(code);
        if (reason) {
          router.replace(`/account-unavailable?reason=${reason}`);
          return;
        }
        const status = (err as { status?: number })?.status;
        if (status === 401 || status === 403) {
          signOut();
          return;
        }
        setMessage("We couldn't reach the server. Retrying…");
        setTimeout(() => {
          if (!cancelled) window.location.reload();
        }, 3000);
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  return <AuthLoading message={message} />;
}
