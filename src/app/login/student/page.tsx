import { redirectToLogin } from "@/lib/redirectToLogin";

export default async function LegacyRoleLogin({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return redirectToLogin(searchParams);
}
