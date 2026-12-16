import { redirect } from "next/navigation";

/**
 * The old per-role sign-in addresses (/login/admin, /login/student,
 * /login/teacher) still arrive from bookmarks and printed links. There is one
 * sign-in now; send them to it, keeping the query (an `?org=` hint) intact.
 */
export async function redirectToLogin(
  searchParams: Promise<Record<string, string | string[] | undefined>>,
): Promise<never> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (typeof value === "string") params.set(key, value);
    else if (Array.isArray(value) && value[0]) params.set(key, value[0]);
  }
  const query = params.toString();
  redirect(query ? `/login?${query}` : "/login");
}
