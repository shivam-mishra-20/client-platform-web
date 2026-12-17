/**
 * Short names ("aliases") — the other ways the daily sheet writes a batch, a
 * teacher, a room or a subject: "10th adv(GSEB)", "Bio", "P2".
 *
 * The API stores and compares them normalised (central-be utils/labels.ts):
 * lowercase, single spaces, letters and digits only. `normalizeLabel` is the
 * same rule, so a list edited here shows what will be saved.
 */

/** Longest short name the API saves. */
export const ALIAS_MAX = 60;

export function normalizeLabel(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

/** The short names in an API row; none when the field is missing. */
export function readAliases(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v !== "") : [];
}

/**
 * Add what was typed to a list. `error` is the sentence to show when there is
 * nothing to add. Whether another batch, teacher, room or subject already has
 * the name is the server's answer.
 */
export function withAlias(
  aliases: string[],
  typed: string,
): { aliases: string[]; error?: undefined } | { aliases?: undefined; error: string } {
  const alias = normalizeLabel(typed);
  if (!alias) return { error: "Type a short name with at least one letter or number." };
  if (alias.length > ALIAS_MAX) return { error: `Keep short names to ${ALIAS_MAX} characters.` };
  if (aliases.includes(alias)) return { error: `"${alias}" is already in the list.` };
  return { aliases: [...aliases, alias] };
}
