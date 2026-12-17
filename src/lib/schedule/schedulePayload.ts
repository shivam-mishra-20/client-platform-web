/**
 * What the admin schedule form sends to POST /schedule and PUT /schedule/:id.
 *
 * The form keeps the students it has picked in `selectedStudents`; the API's
 * field is `students`. The page used to spread the form state into the request
 * as it was, so every pick travelled as `selectedStudents`, which the schema
 * does not have — Mongoose dropped them, and the class reached its whole class
 * and batch and none of the students picked for it. This builds the request
 * with `students`, and only the fields the API reads.
 *
 * `roomNumber: null` is a class without a room, and is sent: on an edit it
 * takes the room away.
 */

import { coTeachersWithout, type CoTeacher } from "./teachers";

export interface ScheduleFormState {
  title: string;
  scheduleType: "regular" | "custom";
  type: string;
  dayOfWeek: number;
  startTimeSlot: string;
  endTimeSlot: string;
  /** "YYYY-MM-DD" (IST) for a dated class; "" for a weekly one. */
  date: string;
  subject: string;
  classLevel: string;
  batch: string;
  batches: string[];
  /** Null when the class has no room. */
  roomNumber: number | null;
  teacherId: string;
  /** Everyone else teaching the class. */
  coTeachers: CoTeacher[];
  /** "Extra Class", a chapter, a time change. Shown to students. */
  notes: string;
  /** The students picked in the form (ids). Sent as `students`. */
  selectedStudents: string[];
}

export interface SchedulePayload extends Omit<ScheduleFormState, "selectedStudents"> {
  students: string[];
  dateKey?: string;
}

/**
 * @param batches    the batches to save, already checked against the class
 *                   (the first is also sent as `batch`, for older readers).
 * @param endTimeSlot a slot's own end when the time is the slot's, not typed.
 */
export function schedulePayload(
  form: ScheduleFormState,
  options: { batches: string[]; endTimeSlot?: string },
): SchedulePayload {
  const { selectedStudents, ...fields } = form;
  const students = Array.from(
    new Set((selectedStudents ?? []).map((id) => String(id ?? "").trim()).filter(Boolean)),
  );
  return {
    ...fields,
    endTimeSlot: options.endTimeSlot ?? form.endTimeSlot,
    batch: options.batches[0] || "",
    batches: options.batches,
    students,
    coTeachers: coTeachersWithout(form.coTeachers, form.teacherId),
    notes: form.notes.trim(),
    // A dated class names its IST day explicitly.
    ...(form.scheduleType === "custom" && form.date ? { dateKey: form.date } : {}),
  };
}
