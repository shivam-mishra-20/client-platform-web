"use client";

import React from "react";
import Link from "next/link";
import PublicShell from "@/components/public/PublicShell";

/**
 * Self-registration is not offered on the web: institutes create accounts and
 * send invitations. Said plainly, with the way forward.
 */
export default function RegisterPage() {
  return (
    <PublicShell>
      <div className="mx-auto w-full max-w-md px-4 py-10 sm:py-16">
        <div className="rounded-2xl bg-white p-6 shadow-xl shadow-slate-200/60 ring-1 ring-slate-200 sm:p-8">
          <h1 className="text-xl font-semibold text-slate-900">Accounts come from your institute</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            There&apos;s no sign-up form here. Your institute creates your account and sends you an invitation link to
            choose your password. If you&apos;re expecting one, ask your institute&apos;s office.
          </p>
          <Link
            href="/login"
            className="bg-brand mt-6 inline-flex rounded-lg px-4 py-2.5 text-sm font-semibold shadow-sm transition-opacity hover:opacity-90"
          >
            I already have an account
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
