"use client";

/**
 * An account that signed in but has nothing here to use — explained, with a way
 * out, instead of a dashboard whose every panel fails.
 *
 *   learner      a public learner's account belongs to the learning app
 *   unattached   the account is not linked to any institute yet
 *   closing      the institute's account is being closed
 */

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import PublicShell from "@/components/public/PublicShell";
import { signOut } from "@/lib/auth";
import { useSession } from "@/lib/useSession";

const COPY: Record<string, { title: string; body: string }> = {
  learner: {
    title: "This account is for the learning app",
    body: "Public learner accounts use the mobile learning app. This site is for accounts created by an institute.",
  },
  unattached: {
    title: "Your account isn't linked to an institute yet",
    body: "Your sign-in worked, but no institute has added you yet. Ask your institute's administrator to add you, then sign in again.",
  },
  closing: {
    title: "This institute's account is unavailable",
    body: "Your institute's account is being closed, so nothing can be opened here. Contact your institute for details.",
  },
};

function Explanation() {
  const params = useSearchParams();
  const session = useSession();
  const copy = COPY[params?.get("reason") ?? ""] ?? {
    title: "This account can't be used here",
    body: "Contact your institute for help.",
  };

  return (
    <PublicShell showSignIn={!session.authed}>
      <div className="mx-auto w-full max-w-md px-4 py-10 sm:py-16">
        <div className="rounded-2xl bg-white p-6 shadow-xl shadow-slate-200/60 ring-1 ring-slate-200 sm:p-8" data-testid="account-unavailable">
          <h1 className="text-xl font-semibold text-slate-900">{copy.title}</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">{copy.body}</p>
          {session.authed ? (
            <button
              type="button"
              onClick={() => signOut()}
              className="bg-brand mt-6 inline-flex rounded-lg px-4 py-2.5 text-sm font-semibold shadow-sm transition-opacity hover:opacity-90"
            >
              Sign out
            </button>
          ) : (
            <Link href="/login" className="bg-brand mt-6 inline-flex rounded-lg px-4 py-2.5 text-sm font-semibold shadow-sm hover:opacity-90">
              Go to sign in
            </Link>
          )}
        </div>
      </div>
    </PublicShell>
  );
}

export default function AccountUnavailablePage() {
  return (
    <Suspense fallback={null}>
      <Explanation />
    </Suspense>
  );
}
