/**
 * One day's classes as the API answers them to the person asking
 * (`/schedule/live`, `/day-view` and `/institute-view` with `?with=day`,
 * central-be services/schedule/scheduleView.ts): the classes, and what they
 * come from. Reading and wording only.
 */
import { todayKey } from "../istDate";
import { momentLabel } from "./scheduleDays";
import type { CoTeacher } from "./teachers";

/** What the day's classes come from. */
export interface DayInfo {
  dateKey: string;
  dayOfWeek: number;
  /** "weekly": the date has no published schedule, so the weekly timetable shows. */
  source: "daily" | "weekly";
  /** Null for the weekly timetable, and for classes from before versions were kept. */
  publishedVersion: number | null;
  publishedAt: string | null;
  /** When the day was last published again. Null if it has not been. */
  updatedAt: string | null;
}

export interface DayClass {
  _id: string;
  title?: string;
  type: "class" | "exam" | "event" | "holiday";
  scheduleType: "regular" | "custom";
  subject: string;
  classLevel: string;
  batch?: string;
  batches?: string[];
  batchLabel?: string;
  /** "Class 9 · Sanyam, ICSE": everyone it is for. Missing from older servers. */
  classLabel?: string;
  /** Null when the class has no room. */
  roomNumber?: number | null;
  /** The room's current name ("P3"). */
  roomName?: string;
  teacherName?: string;
  /** Everyone else teaching the class. */
  coTeachers?: CoTeacher[];
  /** "Extra Class", a chapter, who it is for. */
  notes?: string;
  startTimeSlot: string;
  endTimeSlot: string;
  status?: "past" | "ongoing" | "upcoming";
}

/** The answer to `?with=day`. A server from before it sends the bare list. */
export function readDay(payload: unknown): { day: DayInfo | null; classes: DayClass[] } {
  if (Array.isArray(payload)) return { day: null, classes: payload as DayClass[] };
  const answer = (payload ?? {}) as { day?: DayInfo; classes?: unknown };
  return { day: answer.day ?? null, classes: Array.isArray(answer.classes) ? (answer.classes as DayClass[]) : [] };
}

/** "Updated at 4:12 PM", "Updated 15 Dec, 9:05 PM" when that was another day, "" when it has not been. */
export function updatedLabel(day: DayInfo | null | undefined, now: Date = new Date()): string {
  const moment = momentLabel(day?.updatedAt);
  if (!day?.updatedAt || !moment) return "";
  const isToday = todayKey(new Date(day.updatedAt)) === todayKey(now);
  return isToday ? `Updated at ${moment.split(", ")[1]}` : `Updated ${moment}`;
}

/** For staff: what a date shows, and which version of it. */
export function daySourceLabel(day: DayInfo | null | undefined, now: Date = new Date()): string {
  if (!day) return "";
  if (day.source === "weekly") return "Nothing is published for this date, so it shows the weekly timetable.";
  const version = day.publishedVersion ? `Published, version ${day.publishedVersion}` : "Published";
  const when = updatedLabel(day, now) || momentLabel(day.publishedAt);
  return [version, when].filter(Boolean).join(" · ");
}

export const isTest = (row: { type?: string }): boolean => row.type === "exam";

/** "P3", or "" for a class with no room. */
export function roomLabelOf(row: Pick<DayClass, "roomNumber" | "roomName">): string {
  if (row.roomNumber === null || row.roomNumber === undefined) return "";
  return row.roomName || `Room ${row.roomNumber}`;
}

/** Everyone the class is for: "Class 9 · Sanyam, ICSE". */
export function audienceLabel(row: DayClass): string {
  if (row.classLabel) return row.classLabel;
  const batches = row.batches?.length ? row.batches.join(", ") : row.batch;
  return [`Class ${row.classLevel}`, batches].filter(Boolean).join(" · ");
}
