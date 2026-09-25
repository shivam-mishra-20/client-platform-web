"use client";

import React from "react";
import Link from "next/link";
import { useSession } from "@/lib/useSession";

/**
 * An address that does not exist. Signed in, the way back is the dashboard;
 * signed out, it is sign-in. No account data either way.
 */
export default function NotFound() {
  const session = useSession();
  const home = session.authed ? "/dashboard" : "/login";
  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-slate-50 px-4 py-16" data-testid="not-found">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-xl shadow-slate-200/60 ring-1 ring-slate-200">
        <p className="text-sm font-semibold" style={{ color: "var(--brand-primary)" }}>
          404
        </p>
        <h1 className="mt-2 text-xl font-semibold text-slate-900">This page doesn&apos;t exist</h1>
        <p className="mt-2 text-sm text-slate-600">The link may be old, or the address mistyped.</p>
        <Link href={home} className="bg-brand mt-6 inline-flex rounded-lg px-4 py-2.5 text-sm font-semibold shadow-sm hover:opacity-90">
          {session.authed ? "Back to your dashboard" : "Go to sign in"}
        </Link>
      </div>
    </div>
  );
}
