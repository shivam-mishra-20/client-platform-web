"use client";

import { useTenant } from "./tenant/context";
import { useSession } from "./useSession";
import { LEGACY_PROFILE, PLATFORM_PROFILE } from "./brand";

export interface ResolvedBrand {
  name: string;
  tagline: string | null;
  logoUrl: string | null;
  /** True when the name and logo are an organization's own. */
  isOrganization: boolean;
}

/**
 * The name, tagline and logo a screen should show — from the one place that
 * knows which experience it is in:
 *
 *   legacy session         the legacy source's profile (its screens as before)
 *   organization session   that organization's branding
 *   not signed in          the organization this address or link resolves
 *                          to, if any — otherwise the neutral platform profile
 *
 * No screen needs its own `?? "some institute"` fallback again.
 */
export function useBrand(): ResolvedBrand {
  const tenant = useTenant();
  const session = useSession();

  if (session.authed && session.source === "legacy") {
    return {
      name: LEGACY_PROFILE.name,
      tagline: LEGACY_PROFILE.tagline,
      logoUrl: LEGACY_PROFILE.logoUrl,
      isOrganization: false,
    };
  }
  if (tenant.organizationName) {
    return {
      name: tenant.organizationName,
      tagline: tenant.branding.tagline ?? null,
      logoUrl: tenant.branding.logoUrl ?? null,
      isOrganization: true,
    };
  }
  return {
    name: PLATFORM_PROFILE.name,
    tagline: PLATFORM_PROFILE.tagline,
    logoUrl: PLATFORM_PROFILE.logoUrl,
    isOrganization: false,
  };
}
