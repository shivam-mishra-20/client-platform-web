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

/** The slots in a response, or null when it is not a list of slots. */
export function readTimeSlots(value: unknown): TimeSlot[] | null {
  if (!Array.isArray(value)) return null;
  const ok = value.every(
    (slot) => Boolean(slot) && typeof slot.start === "string" && typeof slot.end === "string",
  );
  return ok ? (value as TimeSlot[]) : null;
}
