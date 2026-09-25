"use client";

import React from "react";
import BrandMark from "./brand/BrandMark";
import { useBrand } from "@/lib/useBrand";

/**
 * The one loading screen for "who is this, and where do they go?" — used while
 * a session is checked, while an account is routed, and while a guard decides.
 *
 * It shows only the brand the page can already prove (the signed-in account's
 * organization, the address's organization, or the neutral platform mark) and
 * never any account data: it is on screen before anything is known.
 */
export default function AuthLoading({ message = "Loading…", fullScreen = true }: { message?: string; fullScreen?: boolean }) {
  const brand = useBrand();
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="auth-loading"
      className={`${fullScreen ? "min-h-screen" : "min-h-[50vh]"} flex flex-col items-center justify-center gap-6 bg-slate-50 px-6`}
    >
      <div className="relative flex items-center justify-center" style={{ width: 88, height: 88 }}>
        <span
          className="absolute inset-0 rounded-full animate-spin"
          style={{
            border: "3px solid rgb(var(--brand-primary-rgb, 79 70 229) / 0.15)",
            borderTopColor: "var(--brand-primary)",
          }}
        />
        <BrandMark name={brand.name} logoUrl={brand.logoUrl} isOrganization={brand.isOrganization} size={52} />
      </div>
      <p className="text-sm font-medium text-slate-500">{message}</p>
    </div>
  );
}
