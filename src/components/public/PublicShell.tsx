"use client";

import React from "react";
import Link from "next/link";
import BrandMark from "../brand/BrandMark";
import { useBrand } from "@/lib/useBrand";

/**
 * The frame of every screen shown to someone who is not signed in: landing,
 * sign-in, invitations, password resets, explanations.
 *
 * Branded only with what the page can know WITHOUT an account — the
 * organization this address or link resolves to, or the neutral platform
 * identity. It never shows a previous session's organization (logout forgets
 * it), never any account data, and never the signed-in navigation.
 */
export default function PublicShell({
  children,
  showSignIn = true,
}: {
  children: React.ReactNode;
  showSignIn?: boolean;
}) {
  const brand = useBrand();
  const year = new Date().getFullYear();

  return (
    <div className="relative min-h-screen flex flex-col bg-slate-50 text-slate-900" data-testid="public-shell">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={{
          background:
            "radial-gradient(56rem 28rem at 0% -10%, var(--brand-primary-soft), transparent 65%), radial-gradient(40rem 24rem at 100% 0%, rgb(var(--brand-primary-rgb, 79 70 229) / 0.07), transparent 60%)",
        }}
      >
        {/* The same slow, brand-lit field as the sign-in screen (globals.css auth-*). */}
        <div className="auth-blob auth-blob-a" style={{ width: "30rem", height: "30rem", top: "-12rem", left: "-8rem", background: "var(--brand-primary)", opacity: 0.1 }} />
        <div className="auth-blob auth-blob-b" style={{ width: "26rem", height: "26rem", top: "8rem", right: "-9rem", background: "var(--brand-secondary)", opacity: 0.1 }} />
        <div className="auth-grid absolute inset-0" />
      </div>

      <header className="relative z-10">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-3" aria-label={`${brand.name} home`}>
            <BrandMark name={brand.name} logoUrl={brand.logoUrl} isOrganization={brand.isOrganization} size={36} />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[15px] font-semibold text-slate-900" data-testid="brand-name">
                {brand.name}
              </span>
              {brand.tagline ? <span className="block truncate text-xs text-slate-500">{brand.tagline}</span> : null}
            </span>
          </Link>
          {showSignIn ? (
            <Link
              href="/login"
              className="bg-brand rounded-lg px-4 py-2 text-sm font-semibold shadow-sm transition-opacity hover:opacity-90 ring-brand"
            >
              Sign in
            </Link>
          ) : null}
        </div>
      </header>

      <main className="relative z-10 flex-1">{children}</main>

      <footer className="relative z-10 border-t border-slate-200/80 bg-white/60">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>
            © {year} {brand.name}
          </span>
          <span>Accounts are created and managed by your institute.</span>
        </div>
      </footer>
    </div>
  );
}
