"use client";

/**
 * The public front door.
 *
 * One way in — "Sign in" — for every account. Which system, organization and
 * role an account belongs to is worked out after sign-in, so nothing here asks
 * (the old Student / Teacher / Admin buttons are gone). Branded with the
 * organization this address resolves to when there is one; neutral otherwise.
 */

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PublicShell from "@/components/public/PublicShell";
import BrandMark from "@/components/brand/BrandMark";
import { useBrand } from "@/lib/useBrand";
import { useSession } from "@/lib/useSession";

const FEATURES = [
  {
    title: "Exams and results",
    body: "Sit tests online, see published results and track progress over time.",
    icon: "M9 12h6m-6 4h6m2 5H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5.59a1 1 0 0 1 .7.29l5.42 5.42a1 1 0 0 1 .29.7V19a2 2 0 0 1-2 2Z",
  },
  {
    title: "Classes and schedules",
    body: "Timetables, holidays and daily plans, kept current by your institute.",
    icon: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2Z",
  },
  {
    title: "Resources and courses",
    body: "Study material, recorded lectures and courses in one place.",
    icon: "M12 6.25v13m0-13C10.83 5.48 9.25 5 7.5 5S4.17 5.48 3 6.25v13C4.17 18.48 5.75 18 7.5 18s3.33.48 4.5 1.25m0-13C13.17 5.48 14.75 5 16.5 5c1.75 0 3.33.48 4.5 1.25v13C19.83 18.48 18.25 18 16.5 18c-1.75 0-3.33.48-4.5 1.25",
  },
];

const AUDIENCES = [
  { title: "Administrators", body: "Run the institute: people, academics, schedules and settings." },
  { title: "Teachers", body: "Build papers and exams, review answers, and share material." },
  { title: "Students and parents", body: "Take exams, see results and follow progress." },
];

export default function Home() {
  const router = useRouter();
  const session = useSession();
  const brand = useBrand();

  // Someone already signed in has nothing to do here.
  useEffect(() => {
    if (session.ready && session.authed) router.replace("/dashboard");
  }, [session.ready, session.authed, router]);

  return (
    <PublicShell>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:pt-16">
        <div className="auth-rise">
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-600 shadow-sm ring-1 ring-slate-200">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--brand-primary)" }} />
            {brand.isOrganization ? "Welcome" : "For institutes, teachers, students and parents"}
          </span>
          <h1
            className="mt-5 text-4xl font-semibold leading-tight tracking-tight text-slate-900 sm:text-5xl"
            data-testid="landing-headline"
          >
            {brand.isOrganization ? brand.name : "Everything your institute runs, in one place."}
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
            {brand.isOrganization
              ? `Sign in to reach your classes, exams, results and schedule at ${brand.name}.`
              : "Exams, results, classes and schedules — one sign-in for administrators, teachers, students and parents, with the account your institute created for you."}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/login"
              className="bg-brand inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold shadow-md transition-opacity hover:opacity-90 ring-brand"
              data-testid="landing-sign-in"
            >
              Sign in
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden="true">
                <path fillRule="evenodd" d="M3 10a.75.75 0 0 1 .75-.75h10.64L10.2 5.3a.75.75 0 1 1 1.04-1.1l5.5 5.25a.75.75 0 0 1 0 1.1l-5.5 5.25a.75.75 0 1 1-1.04-1.1l4.2-3.95H3.75A.75.75 0 0 1 3 10Z" clipRule="evenodd" />
              </svg>
            </Link>
            <a href="#accounts" className="rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:text-slate-900">
              How do I get an account?
            </a>
          </div>
        </div>

        <div className="auth-rise relative" style={{ animationDelay: "120ms" }}>
          <div
            aria-hidden="true"
            className="absolute -inset-6 rounded-[2rem] opacity-60 blur-2xl"
            style={{ background: "linear-gradient(135deg, var(--brand-primary-soft), transparent)" }}
          />
          <div className="relative rounded-3xl bg-white p-6 shadow-xl shadow-slate-200/70 ring-1 ring-slate-200">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-5">
              <BrandMark name={brand.name} logoUrl={brand.logoUrl} isOrganization={brand.isOrganization} size={48} />
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-900">{brand.name}</p>
                <p className="text-xs text-slate-500">{brand.tagline ?? "Your learning portal"}</p>
              </div>
            </div>
            <ul className="mt-5 space-y-4">
              {FEATURES.map((f) => (
                <li key={f.title} className="flex gap-3">
                  <span
                    className="flex h-10 w-10 flex-none items-center justify-center rounded-xl"
                    style={{ background: "var(--brand-primary-soft)", color: "var(--brand-primary)" }}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-5 w-5" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d={f.icon} />
                    </svg>
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{f.title}</span>
                    <span className="block text-sm text-slate-500">{f.body}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="border-t border-slate-200/80 bg-white/70">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-12 sm:grid-cols-3 sm:px-6">
          {AUDIENCES.map((a) => (
            <div key={a.title} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
              <p className="text-sm font-semibold text-slate-900">{a.title}</p>
              <p className="mt-1.5 text-sm text-slate-500">{a.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="accounts" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl bg-white p-6 ring-1 ring-slate-200 sm:flex sm:items-center sm:justify-between sm:gap-8">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">How do I get an account?</h2>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
              Your institute creates it and sends you an invitation link to choose your password. Already have one? Sign
              in with the same email and password on every device — there is no separate student, teacher or admin
              login.
            </p>
          </div>
          <Link
            href="/login"
            className="mt-4 inline-flex rounded-lg px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 sm:mt-0"
          >
            Go to sign in
          </Link>
        </div>
      </section>
    </PublicShell>
  );
}
