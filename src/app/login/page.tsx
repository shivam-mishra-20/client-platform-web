"use client";

/**
 * The single sign-in screen.
 *
 * Credentials only — no role to pick. After sign-in `/dashboard` decides
 * everything: which system the account belongs to, its organization, its role,
 * and therefore which screens it gets.
 */

import React, { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PublicShell from "@/components/public/PublicShell";
import BrandMark from "@/components/brand/BrandMark";
import LoginForm from "@/components/LoginForm";
import { useBrand } from "@/lib/useBrand";
import { useSession } from "@/lib/useSession";

function SignIn() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const brand = useBrand();

  useEffect(() => {
    if (session.ready && session.authed) router.replace("/dashboard");
  }, [session.ready, session.authed, router]);

  const notice =
    params?.get("session") === "expired"
      ? "Your session has ended. Please sign in again."
      : params?.get("signedOut")
        ? "You have signed out."
        : null;

  return (
    <PublicShell showSignIn={false}>
      <div className="mx-auto w-full max-w-md px-4 py-10 sm:py-16">
        <div className="rounded-2xl bg-white p-6 shadow-xl shadow-slate-200/60 ring-1 ring-slate-200 sm:p-8">
          <div className="mb-6 flex items-center gap-3.5">
            <BrandMark name={brand.name} logoUrl={brand.logoUrl} isOrganization={brand.isOrganization} size={46} />
            <div className="min-w-0">
              <h1 className="text-xl font-semibold text-slate-900">Sign in</h1>
              <p className="truncate text-sm text-slate-500" data-testid="login-subtitle">
                {brand.isOrganization ? `to ${brand.name}` : "with the account your institute gave you"}
              </p>
            </div>
          </div>

          {notice ? (
            <div role="status" className="mb-5 rounded-lg bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600 ring-1 ring-slate-200" data-testid="login-notice">
              {notice}
            </div>
          ) : null}

          <LoginForm />
        </div>

        <p className="mt-6 text-center text-xs leading-relaxed text-slate-500">
          Administrators, teachers, students and parents all sign in here. You&apos;ll be taken to the right place for
          your account.
        </p>
      </div>
    </PublicShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <SignIn />
    </Suspense>
  );
}
