"use client";

/**
 * The single sign-in screen.
 *
 * Credentials only — no role to pick. After sign-in `/dashboard` decides
 * everything: which system the account belongs to, its organization, its role,
 * and therefore which screens it gets.
 *
 * ── Whose screen this is ────────────────────────────────────────────────────
 * Branded only with what the page can know WITHOUT an account: the
 * organization its address resolves to (the Host, or an institute's own
 * `?org=` link), or the neutral platform identity. Never a previous session's
 * institute — signing out and a session ending both forget it — and never
 * anything of an account. Until the address's branding has been looked up, the
 * identity is a placeholder rather than the neutral name, so an institute's
 * own sign-in link never flashes someone else's name first.
 *
 * ── Why a notice is read once ───────────────────────────────────────────────
 * `?signedOut=1`, `?session=expired` and `?reason=signin` explain why someone
 * is here. They are read on arrival and then dropped from the address, so a
 * refresh shows the plain sign-in rather than repeating "you signed out".
 */

import React, { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import BrandMark from "@/components/brand/BrandMark";
import LoginForm from "@/components/LoginForm";
import AuthLoading from "@/components/AuthLoading";
import { useBrand, type ResolvedBrand } from "@/lib/useBrand";
import { useSession } from "@/lib/useSession";
import { useTenant } from "@/lib/tenant/context";

type Notice = "signed-out" | "expired" | "required";

const NOTICE_PARAMS = ["signedOut", "session", "reason"];

function noticeFrom(params: URLSearchParams | null): Notice | null {
  if (params?.get("signedOut")) return "signed-out";
  if (params?.get("session") === "expired") return "expired";
  if (params?.get("reason") === "signin") return "required";
  return null;
}

const FEATURES = [
  {
    title: "Exams and results",
    body: "Sit tests online and follow published results over time.",
    icon: "M9 12h6m-6 4h6m2 5H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5.59a1 1 0 0 1 .7.29l5.42 5.42a1 1 0 0 1 .29.7V19a2 2 0 0 1-2 2Z",
  },
  {
    title: "Classes and schedules",
    body: "Timetables, holidays and daily plans, kept current by your institute.",
    icon: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2Z",
  },
  {
    title: "Courses and resources",
    body: "Study material and recorded lectures, all in one place.",
    icon: "M12 6.25v13m0-13C10.83 5.48 9.25 5 7.5 5S4.17 5.48 3 6.25v13C4.17 18.48 5.75 18 7.5 18s3.33.48 4.5 1.25m0-13C13.17 5.48 14.75 5 16.5 5c1.75 0 3.33.48 4.5 1.25v13C19.83 18.48 18.25 18 16.5 18c-1.75 0-3.33.48-4.5 1.25",
  },
];

function Icon({ d, className = "h-5 w-5" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} className={className} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
  );
}

/** The institute's identity, or a placeholder of the same size while it is looked up. */
function Identity({ brand, ready, size, tone }: { brand: ResolvedBrand; ready: boolean; size: number; tone: "light" | "dark" }) {
  if (!ready) {
    return (
      <span className="flex items-center gap-3" aria-hidden="true" data-testid="brand-pending">
        <span className={`auth-skeleton rounded-xl ${tone === "dark" ? "auth-skeleton-dark" : ""}`} style={{ width: size, height: size }} />
        <span className={`auth-skeleton h-3.5 w-28 rounded-full ${tone === "dark" ? "auth-skeleton-dark" : ""}`} />
      </span>
    );
  }
  return (
    <span className="flex min-w-0 items-center gap-3">
      <BrandMark name={brand.name} logoUrl={brand.logoUrl} isOrganization={brand.isOrganization} size={size} />
      <span className="min-w-0 leading-tight">
        <span
          className={`block truncate font-semibold ${tone === "dark" ? "text-[15px] text-white" : "text-sm text-slate-900"}`}
          data-testid="brand-name"
        >
          {brand.name}
        </span>
        {brand.tagline ? (
          <span className={`block truncate text-xs ${tone === "dark" ? "text-slate-400" : "text-slate-500"}`}>{brand.tagline}</span>
        ) : null}
      </span>
    </span>
  );
}

/** The large-screen panel: the institute (or the platform), on a dark field lit in its colours. */
function BrandPanel({ brand, ready }: { brand: ResolvedBrand; ready: boolean }) {
  const year = new Date().getFullYear();
  return (
    <aside className="relative hidden overflow-hidden bg-slate-950 text-white lg:flex" data-testid="login-brand-panel">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="auth-blob auth-blob-a" style={{ width: "36rem", height: "36rem", top: "-12rem", left: "-10rem", background: "var(--brand-primary)", opacity: 0.5 }} />
        <div className="auth-blob auth-blob-b" style={{ width: "30rem", height: "30rem", bottom: "-10rem", right: "-8rem", background: "var(--brand-secondary)", opacity: 0.42 }} />
        <div className="auth-blob auth-blob-c" style={{ width: "18rem", height: "18rem", top: "42%", left: "38%", background: "var(--brand-primary)", opacity: 0.22 }} />
        <div className="auth-grid auth-grid-dark absolute inset-0" />
      </div>

      <div className="relative z-10 flex w-full flex-col justify-between p-10 xl:p-14">
        <Link href="/" className="w-fit rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/60" aria-label="Home">
          <Identity brand={brand} ready={ready} size={44} tone="dark" />
        </Link>

        <div className="max-w-xl">
          {ready ? (
            <div className="auth-rise">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
                {brand.isOrganization ? "Welcome back" : "One sign-in for everyone"}
              </p>
              <h2 className="mt-4 text-4xl font-semibold leading-[1.1] tracking-tight xl:text-5xl" data-testid="login-headline">
                {brand.isOrganization ? brand.name : "Everything your institute runs, in one place."}
              </h2>
              <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-300">
                {brand.isOrganization
                  ? "Your classes, exams, results and schedule — sign in to pick up where you left off."
                  : "Exams, results, classes and schedules — with the account your institute created for you."}
              </p>
            </div>
          ) : (
            <div aria-hidden="true" className="space-y-4">
              <span className="auth-skeleton auth-skeleton-dark block h-3 w-40 rounded-full" />
              <span className="auth-skeleton auth-skeleton-dark block h-10 w-4/5 rounded-2xl" />
              <span className="auth-skeleton auth-skeleton-dark block h-4 w-3/5 rounded-full" />
            </div>
          )}

          <ul className="mt-12 space-y-5">
            {FEATURES.map((feature, i) => (
              <li key={feature.title} className="auth-rise flex gap-4" style={{ animationDelay: `${120 + i * 90}ms` }}>
                <span
                  className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl text-white ring-1 ring-white/15"
                  style={{ background: "rgb(var(--brand-primary-rgb, 79 70 229) / 0.28)" }}
                >
                  <Icon d={feature.icon} />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-white">{feature.title}</span>
                  <span className="mt-0.5 block text-sm text-slate-400">{feature.body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span className="flex items-center gap-2">
            <Icon
              d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z"
              className="h-4 w-4 text-slate-400"
            />
            Your institute creates and manages your account.
          </span>
          <span>
            © {year} {ready ? brand.name : ""}
          </span>
        </div>
      </div>
    </aside>
  );
}

function NoticeBanner({ notice }: { notice: Exclude<Notice, "signed-out"> }) {
  const expired = notice === "expired";
  return (
    <div
      role="status"
      className={`mb-5 flex gap-3 rounded-2xl border px-4 py-3 ${expired ? "border-amber-200 bg-amber-50/90" : "border-sky-200 bg-sky-50/90"}`}
    >
      <Icon
        d={
          expired
            ? "M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
            : "M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z"
        }
        className={`mt-0.5 h-5 w-5 flex-none ${expired ? "text-amber-500" : "text-sky-500"}`}
      />
      <p className="text-sm leading-relaxed text-slate-700" data-testid="login-notice">
        {expired ? "Your session has ended. Please sign in again." : "Please sign in to continue."}
      </p>
    </div>
  );
}

function SignedOutToast({ onClose }: { onClose: () => void }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={reduceMotion ? false : { opacity: 0, y: -14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -14, scale: 0.98 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className="fixed inset-x-0 top-4 z-50 mx-auto flex w-[min(92vw,24rem)] items-start gap-3 rounded-2xl bg-white/95 px-4 py-3 shadow-xl shadow-slate-900/10 ring-1 ring-slate-900/5 backdrop-blur"
      data-testid="login-toast"
    >
      <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
        <Icon d="m4.5 12.75 6 6 9-13.5" className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-slate-900" data-testid="login-notice">
          You have signed out.
        </span>
        <span className="block text-xs text-slate-500">Sign in again whenever you&apos;re ready.</span>
      </span>
      <button
        type="button"
        onClick={onClose}
        className="-mr-1 flex h-7 w-7 flex-none items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
        aria-label="Dismiss"
      >
        <Icon d="M6 18 18 6M6 6l12 12" className="h-4 w-4" />
      </button>
    </motion.div>
  );
}

// The sign-in renders inside a Suspense boundary (it reads the search params),
// so it can hydrate AFTER the app-wide tenant provider has already answered —
// typically when a session is stored, or after the signed-out redirect. Its
// first client render must still be the server's (placeholders), or React
// throws a hydration error and re-renders the whole page on the client.
const subscribeToNothing = () => () => {};
function useHydrated(): boolean {
  return useSyncExternalStore(subscribeToNothing, () => true, () => false);
}

function SignIn() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const brand = useBrand();
  const tenant = useTenant();
  const hydrated = useHydrated();
  const [notice] = useState<Notice | null>(() => noticeFrom(params));
  const [toast, setToast] = useState(notice === "signed-out");
  const year = new Date().getFullYear();

  // Someone already signed in has nothing to do here.
  useEffect(() => {
    if (session.ready && session.authed) router.replace("/dashboard");
  }, [session.ready, session.authed, router]);

  // The notice is shown once; the address goes back to the plain sign-in
  // (keeping anything else it carried, such as an institute's `?org=`).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (!NOTICE_PARAMS.some((key) => url.searchParams.has(key))) return;
    for (const key of NOTICE_PARAMS) url.searchParams.delete(key);
    router.replace(`${url.pathname}${url.search}`, { scroll: false });
  }, [router]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(false), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (session.ready && session.authed) return <AuthLoading message="Opening your dashboard…" />;

  // The address's organization is known once the public branding lookup has
  // answered (or failed): until then, placeholders — never a guess.
  const ready = hydrated && !tenant.loading;

  return (
    <div className="relative min-h-dvh bg-slate-50 text-slate-900" data-testid="login-screen">
      <AnimatePresence>{toast ? <SignedOutToast onClose={() => setToast(false)} /> : null}</AnimatePresence>

      <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <BrandPanel brand={brand} ready={ready} />

        <main className="relative flex min-h-dvh flex-col overflow-hidden">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            <div className="auth-blob auth-blob-b" style={{ width: "26rem", height: "26rem", top: "-9rem", right: "-7rem", background: "var(--brand-primary)", opacity: 0.14 }} />
            <div className="auth-blob auth-blob-a" style={{ width: "22rem", height: "22rem", bottom: "-8rem", left: "-6rem", background: "var(--brand-secondary)", opacity: 0.12 }} />
            <div className="auth-grid absolute inset-0" />
          </div>

          <header className="relative z-10 flex h-16 items-center px-4 sm:px-8 lg:hidden">
            <Link href="/" className="min-w-0 rounded-xl" aria-label="Home">
              <Identity brand={brand} ready={ready} size={36} tone="light" />
            </Link>
          </header>

          <div className="relative z-10 flex flex-1 items-center justify-center px-4 pb-8 pt-2 sm:px-8 lg:py-12">
            <div className="w-full max-w-[26rem]">
              <div className="auth-card auth-rise relative overflow-hidden rounded-[1.75rem] bg-white/85 p-6 ring-1 ring-slate-900/[0.06] backdrop-blur-xl sm:p-8">
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-1"
                  style={{ background: "linear-gradient(90deg, var(--brand-primary), var(--brand-secondary))" }}
                />
                <div className="mb-6">
                  <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Sign in</h1>
                  {ready ? (
                    <p className="mt-1.5 text-sm text-slate-500" data-testid="login-subtitle">
                      {brand.isOrganization ? `to ${brand.name}` : "with the account your institute gave you"}
                    </p>
                  ) : (
                    <span aria-hidden="true" className="auth-skeleton mt-2.5 block h-3.5 w-52 rounded-full" />
                  )}
                </div>

                {notice === "expired" || notice === "required" ? <NoticeBanner notice={notice} /> : null}

                <LoginForm />
              </div>

              <p className="auth-rise mt-6 px-2 text-center text-xs leading-relaxed text-slate-500" style={{ animationDelay: "120ms" }}>
                Administrators, teachers, students and parents all sign in here. You&apos;ll be taken to the right place for your
                account.
              </p>
            </div>
          </div>

          <footer className="relative z-10 px-4 pb-6 text-center text-xs text-slate-400 lg:hidden">
            © {year} {ready ? brand.name : ""}
          </footer>
        </main>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <SignIn />
    </Suspense>
  );
}
