"use client";

import React from "react";
import Link from "next/link";
import PublicShell from "@/components/public/PublicShell";
import { useSession } from "@/lib/useSession";

/**
 * An address that does not exist. Signed in, the way back is the dashboard,
 * under the account's own navigation; signed out, it is sign-in, inside the
 * public frame every signed-out screen shares. No account data either way.
 */
function Explanation({ authed }: { authed: boolean }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4 py-16" data-testid="not-found">
      <div className="w-full max-w-md rounded-3xl bg-white/90 p-8 text-center shadow-xl shadow-slate-200/60 ring-1 ring-slate-200 backdrop-blur">
        <p className="text-sm font-semibold tracking-wide" style={{ color: "var(--brand-primary)" }}>
          404
        </p>
        <h1 className="mt-2 text-xl font-semibold text-slate-900">This page doesn&apos;t exist</h1>
        <p className="mt-2 text-sm text-slate-600">The link may be old, or the address mistyped.</p>
        <Link
          href={authed ? "/dashboard" : "/login"}
          className="bg-brand ring-brand mt-6 inline-flex rounded-xl px-5 py-2.5 text-sm font-semibold shadow-sm transition-opacity hover:opacity-90"
        >
          {authed ? "Back to your dashboard" : "Go to sign in"}
        </Link>
      </div>
    </div>
  );
}

export default function NotFound() {
  const session = useSession();
  if (session.ready && session.authed) return <Explanation authed />;
  return (
    <PublicShell>
      <Explanation authed={false} />
    </PublicShell>
  );
}
