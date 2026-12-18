/**
 * The admin schedule's time slots come from the API, never from a copy here.
 *
 * GET /schedule/timeslots answers with the institute's saved slots, or — when it
 * has saved none — the defaults in the backend (central-be
 * src/core/config/timeSlots.ts). The page used to carry its own copy of those
 * defaults and showed it for the morning views, so slots an admin had saved
 * were replaced by the old defaults whenever the page reloaded its data.
 */

export type TimeSlotView = "morning" | "morning2" | "evening" | "all";

export interface TimeSlot {
  start: string;
  end: string;
  label: string;
}

/** The request for a view. Evening is the API's default (no `view`). */
export function timeSlotsPath(view: TimeSlotView): string {
  return view === "evening" ? "/schedule/timeslots" : `/schedule/timeslots?view=${view}`;
}

/**
 * Columns for classes that start at no slot of the institute's. A class that
 * starts with a slot but ends later (a merged cell, 5:30 to 7:30) stays in that
 * slot's column: one long class must not make every other class in the column,
 * or a room's free hour, read as 5:30 to 7:30.
 */
export function extraSlots(slots: TimeSlot[], used: TimeSlot[]): TimeSlot[] {
  const starts = new Set(slots.map((slot) => slot.start));
  return used.filter((slot) => !starts.has(slot.start));
}

/** The slots in a response, or null when it is not a list of slots. */
export function readTimeSlots(value: unknown): TimeSlot[] | null {
  if (!Array.isArray(value)) return null;
  const ok = value.every(
    (slot) => Boolean(slot) && typeof slot.start === "string" && typeof slot.end === "string",
  );
  return ok ? (value as TimeSlot[]) : null;
}
