/**
 * "Remember this": when the admin says what an unknown name on the sheet means,
 * the name can be saved as a short name ("alias") of that batch, teacher or
 * room, so the next sheet is read without asking.
 *
 * The rules are pure. `saveName` is the only part that calls the API, through
 * the function it is given.
 */
import { normalizeLabel, readAliases, withAlias } from "./aliases";
import { chooseRoom, nameTeacher, unknownTeachers, withDefaultSubject, type ReviewRow } from "./importReview";
import { parseRooms } from "./rooms";
import { batchesOf, type DefaultSubjects, type SheetLine } from "./sheetImport";

export type NamedRow = ReviewRow & SheetLine & { tempId: string };

/** A name the admin has just settled, and could have remembered. */
export interface NameOffer {
  kind: "batch" | "teacher" | "room";
  /** As the sheet prints it: "9th Nayan", "Zoya ma'am", "P9". */
  printed: string;
  /** Batch or teacher id, or the room's number. */
  targetId: string;
  targetName: string;
  /** A row it was settled on. The offer lasts as long as that row says so. */
  tempId: string;
}

const sameName = (a: Pick<NameOffer, "kind" | "printed">, b: Pick<NameOffer, "kind" | "printed">) =>
  a.kind === b.kind && normalizeLabel(a.printed) === normalizeLabel(b.printed);

/** The newest answer for a name replaces the earlier one. */
export function withOffer(offers: NameOffer[], offer: NameOffer): NameOffer[] {
  return normalizeLabel(offer.printed) ? [...withoutOffer(offers, offer), offer] : offers;
}

export function withoutOffer(offers: NameOffer[], offer: Pick<NameOffer, "kind" | "printed">): NameOffer[] {
  return offers.filter((o) => !sameName(o, offer));
}

/** Whether the row it was settled on still says the same. */
export function offerStands(offer: NameOffer, rows: NamedRow[]): boolean {
  const row = rows.find((r) => r.tempId === offer.tempId);
  if (!row) return false;
  if (offer.kind === "room") return String(row.roomNumber) === offer.targetId;
  if (offer.kind === "teacher") {
    return row.teacherId === offer.targetId || (row.coTeachers ?? []).some((t) => t.teacherId === offer.targetId);
  }
  const batches = batchesOf(row);
  return batches.length === 1 && batches[0] === offer.targetName;
}

/**
 * The printed name behind what a row holds now: unknown still, or settled a
 * moment ago. So a wrong pick that is corrected offers the corrected one.
 */
export function printedRoom(row: NamedRow, offers: NameOffer[]): string {
  const settled = offers.find((o) => o.kind === "room" && o.tempId === row.tempId && offerStands(o, [row]));
  return row.roomNumber === null ? (row.roomText ?? "") : (settled?.printed ?? "");
}

export function printedMainTeacher(row: NamedRow, offers: NameOffer[]): string {
  if (!row.teacherId) return (row.teacherName ?? "").trim();
  const settled = offers.find((o) => o.kind === "teacher" && o.tempId === row.tempId && o.targetId === row.teacherId);
  return settled?.printed ?? "";
}

function isOpenFor(row: NamedRow, offer: NameOffer): boolean {
  if (offer.kind === "room") return row.roomNumber === null && normalizeLabel(row.roomText) === normalizeLabel(offer.printed);
  if (offer.kind === "teacher") {
    return unknownTeachers(row).some((name) => normalizeLabel(name) === normalizeLabel(offer.printed));
  }
  // A label's rows are settled together, so there are no others.
  return false;
}

/** The other rows that print the same name and still wait for an answer. */
export function rowsStillAsking(rows: NamedRow[], offer: NameOffer): number {
  return rows.filter((row) => isOpenFor(row, offer)).length;
}

/** Give those rows the answer too. */
export function answerEverywhere<T extends NamedRow>(rows: T[], offer: NameOffer, defaults?: DefaultSubjects): T[] {
  return rows.map((row) => {
    if (!isOpenFor(row, offer)) return row;
    if (offer.kind === "room") return { ...row, ...chooseRoom(row, Number(offer.targetId)) };
    const teacher = { id: offer.targetId, name: offer.targetName };
    return withDefaultSubject({ ...row, ...nameTeacher(row, offer.printed, teacher) }, defaults);
  });
}

type Api = (path: string, options?: RequestInit) => Promise<unknown>;

/**
 * Save the name. Throws the server's own sentence when it cannot be: another
 * batch, teacher or room already has it.
 *
 * Teachers and rooms are saved as a whole list, so the list is read first: the
 * one this screen loaded may have changed since.
 */
export async function saveName(offer: NameOffer, api: Api): Promise<void> {
  const body = (value: unknown) => JSON.stringify(value);
  const id = encodeURIComponent(offer.targetId);

  if (offer.kind === "batch") {
    await api(`/schedule/batches/${id}/aliases`, { method: "POST", body: body({ alias: offer.printed }) });
    return;
  }

  if (offer.kind === "teacher") {
    const profiles = (await api("/schedule/teacher-profiles")) as { id?: string; aliases?: unknown }[] | null;
    const profile = (Array.isArray(profiles) ? profiles : []).find((t) => String(t.id) === offer.targetId);
    const aliases = added(readAliases(profile?.aliases), offer.printed);
    if (aliases) await api(`/schedule/teacher-profiles/${id}`, { method: "PUT", body: body({ aliases }) });
    return;
  }

  const rooms = parseRooms(await api("/schedule/rooms"));
  const room = rooms.find((r) => String(r.number) === offer.targetId);
  if (!room) throw new Error(`${offer.targetName} is no longer in the room list.`);
  const aliases = added(room.aliases, offer.printed);
  if (!aliases) return;
  await api("/schedule/rooms", {
    method: "PUT",
    body: body({
      rooms: rooms.map(({ number, name, capacity, active, aliases: current }) => ({
        number,
        name,
        capacity,
        active,
        aliases: number === room.number ? aliases : current,
      })),
    }),
  });
}

/** The list with the name on it; null when it is there already. */
function added(aliases: string[], printed: string): string[] | null {
  if (aliases.includes(normalizeLabel(printed))) return null;
  const next = withAlias(aliases, printed);
  if (!next.aliases) throw new Error(next.error);
  return next.aliases;
}
