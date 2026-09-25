"use client";

import React from "react";
import { monogramOf } from "@/lib/brand";

/**
 * An organization's logo, or its initials on its own colours — or, when there
 * is no organization at all, a neutral mark. Never another institute's logo.
 */
export default function BrandMark({
  name,
  logoUrl,
  isOrganization,
  size = 40,
  className = "",
}: {
  name: string;
  logoUrl: string | null;
  isOrganization: boolean;
  size?: number;
  className?: string;
}) {
  const box: React.CSSProperties = { width: size, height: size };
  if (logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoUrl}
        alt={`${name} logo`}
        style={box}
        className={`rounded-xl object-cover bg-white ring-1 ring-black/5 ${className}`}
        data-testid="brand-logo"
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      style={{
        ...box,
        background: "linear-gradient(135deg, var(--brand-primary), var(--brand-secondary))",
        color: "var(--brand-on-primary)",
        fontSize: Math.round(size * 0.38),
      }}
      className={`rounded-xl flex items-center justify-center font-semibold shadow-sm ${className}`}
      data-testid="brand-monogram"
    >
      {isOrganization ? (
        monogramOf(name)
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} style={{ width: size * 0.52, height: size * 0.52 }}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.26 10.15A60.4 60.4 0 0 0 3.77 16.5 48.6 48.6 0 0 0 12 20.9a48.6 48.6 0 0 0 8.23-4.4 60.5 60.5 0 0 0-.49-6.35m-15.48 0A50.6 50.6 0 0 0 1.6 9.34 59.9 59.9 0 0 1 12 3.5a59.9 59.9 0 0 1 10.4 5.84c-.9.25-1.78.52-2.66.81m-15.48 0A50.7 50.7 0 0 1 12 13.49a50.7 50.7 0 0 1 7.74-3.34" />
        </svg>
      )}
    </div>
  );
}
