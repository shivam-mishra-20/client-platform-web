import type { Metadata } from "next";
import React, { Suspense } from "react";
import { Poppins } from "next/font/google";
import { connection } from "next/server";
import "./globals.css";
import Navbar from "../components/navbar";
import { Toaster } from "sonner";
import { TenantProvider } from "../lib/tenant/context";
import AuthLoading from "../components/AuthLoading";
import { PLATFORM_PROFILE } from "../lib/brand";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["300", "400", "600", "700"],
});

// Neutral by default. The signed-in account's organization (or, for a legacy
// session, the legacy source's profile) replaces title and icon at runtime —
// see lib/tenant/branding.ts. No institute's identity is the page default.
export const metadata: Metadata = {
  title: PLATFORM_PROFILE.title,
  description: "Exams, results, classes and schedules for your institute",
  icons: {
    icon: "/brand-mark.svg",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Every page renders per request: the Content-Security-Policy's script nonce
  // (src/middleware.ts) is new on each response, and a prerendered page would
  // carry none — its scripts would be refused.
  await connection();
  return (
    <html lang="en">
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css"
          integrity="sha384-n8MVd4RsNIU0tAv4ct0nTaAbDJwPJzDEaqSD1odI+WdtXRGWt2kTvGFasHpSy3SV"
          crossOrigin="anonymous"
        />
      </head>
      <body className={`${poppins.variable} antialiased`}>
        {/* One `/api/me/context` for the whole tree: organization, branding,
            modules, permissions and configuration. It resolves to null on a
            pinned api-legacy deployment, and everything below behaves exactly
            as it did before tenancy existed when it does. */}
        <TenantProvider>
          {/* Navbar and other client components must be rendered inside a Suspense boundary
              to allow client-side hooks like useSearchParams/usePathname to work during
              server rendering without causing a CSR bailout error. */}
          <Suspense fallback={<div style={{ height: 64 }} />}>
            <Navbar />
          </Suspense>

          {/* Page content (children) may include client components too — wrap in Suspense */}
          <Suspense fallback={<AuthLoading />}>{children}</Suspense>

          <Suspense fallback={null}>
            <Toaster richColors position="top-right" />
          </Suspense>
        </TenantProvider>
      </body>
    </html>
  );
}
