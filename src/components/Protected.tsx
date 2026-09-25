"use client";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchMe, getToken, homeFor, setUser, User } from "../lib/auth";
import { unavailableReasonFor } from "../lib/experience";
import AuthLoading from "./AuthLoading";

type Props = {
  children: React.ReactNode;
  requiredRole?: "admin" | "teacher" | "student" | "parent";
  redirectTo?: string;
};

export default function Protected({
  children,
  requiredRole,
  redirectTo = "/login",
}: Props) {
  const router = useRouter();
  const [ok, setOk] = useState(false);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      router.replace(redirectTo);
      return;
    }
    (async () => {
      try {
        const me = (await fetchMe()) as User;
        if (!me || !me.role) throw new Error("unauthorized");
        setUser(me);
        if (requiredRole && me.role !== requiredRole) {
          // Route to their own dashboard if role mismatch. This is navigation,
          // not authorization: every API the destination calls is authorized
          // by the server for this account.
          router.replace(homeFor(me.role));
          return;
        }
        setOk(true);
      } catch (err) {
        // An account that signed in but has nothing here gets an explanation,
        // not a bounce back to a sign-in that will "work" again.
        const reason = unavailableReasonFor((err as { data?: { code?: string } })?.data?.code);
        router.replace(reason ? `/account-unavailable?reason=${reason}` : redirectTo);
      }
    })();
  }, [router, redirectTo, requiredRole]);

  if (!ok) {
    return <AuthLoading message="Checking your session…" fullScreen={false} />;
  }
  return <>{children}</>;
}
