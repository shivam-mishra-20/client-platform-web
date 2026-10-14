import { NextResponse, type NextRequest } from "next/server";
import { contentSecurityPolicy, newNonce } from "./lib/csp";

/**
 * A Content-Security-Policy with a fresh script nonce on every page response
 * (see lib/csp.ts). The nonce goes on the REQUEST's CSP header too: that is
 * where Next reads it to stamp its own scripts while rendering. Pages render
 * dynamically for this (app/layout.tsx), since a prerendered page would carry
 * no nonce. The other security headers stay in next.config.ts.
 */
export function middleware(request: NextRequest) {
  const nonce = newNonce();
  const policy = contentSecurityPolicy(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: [
    {
      // Pages only: not build assets, image optimisation or public files —
      // nor the app-design preview, which carries its own policy
      // (next.config.ts) because its static scripts have no nonce.
      source: "/((?!_next/static|_next/image|design-preview|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|webmanifest)$).*)",
      // Prefetches render no HTML of their own.
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
