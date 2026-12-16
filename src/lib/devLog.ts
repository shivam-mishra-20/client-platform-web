/**
 * Diagnostics for development only.
 *
 * `process.env.NODE_ENV` is inlined at build time, so in a production build
 * this is an empty function and its calls are dead code: nothing reaches a
 * browser console that a student, a parent or anyone at their screen could
 * read. Never pass it a token, a password, a request body or a response
 * payload — even in development, log what happened, not the data it carried.
 */
export function devLog(...parts: unknown[]): void {
  if (process.env.NODE_ENV === "production") return;
  console.debug(...parts);
}

/** A URL without its query string — queries carry search terms, emails, ids. */
export function redactUrl(url: string): string {
  return url.split("?")[0];
}
