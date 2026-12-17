/**
 * Calendar dates and clock times in India Standard Time, on any device.
 *
 * Every schedule date means IST (Asia/Kolkata), whatever the browser's
 * timezone. Never build a schedule date with `toISOString()` (the UTC date: the
 * previous day before 05:30 IST) or with `getDate()` / `getDay()` (the
 * device's own timezone).
 *
 * A "date key" is a calendar date written "YYYY-MM-DD"; it is what the API
 * takes and returns (`date=`, `dateKey`). Keys compare correctly as strings.
 *
 * The client copy of central-be's src/utils/istDate.ts (same rules, same
 * names); keep the two in step.
 */

export const IST_TIME_ZONE = "Asia/Kolkata";

const DAY_MS = 24 * 60 * 60 * 1000;
/** IST is UTC+05:30, with no daylight saving. */
const IST_OFFSET_MS = 330 * 60 * 1000;
const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const istFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: IST_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function parseKey(value: unknown): { year: number; month: number; day: number } | null {
  if (typeof value !== "string") return null;
  const match = DATE_KEY_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    return null;
  }
  return { year, month, day };
}

function requireKey(value: string): { year: number; month: number; day: number } {
  const parsed = parseKey(value);
  if (!parsed) throw new RangeError(`Expected a "YYYY-MM-DD" date, got ${JSON.stringify(value)}`);
  return parsed;
}

function istParts(date: Date): { year: number; month: number; day: number; hour: number; minute: number } {
  if (Number.isNaN(date.getTime())) throw new RangeError("Invalid Date");
  const parts: Record<string, number> = {};
  for (const part of istFormatter.formatToParts(date)) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour === 24 ? 0 : parts.hour,
    minute: parts.minute,
  };
}

/** True for a real calendar date written exactly "YYYY-MM-DD". */
export function isDateKey(value: unknown): value is string {
  return parseKey(value) !== null;
}

/** The IST calendar date of an instant, "YYYY-MM-DD". */
export function toDateKey(date: Date): string {
  const { year, month, day } = istParts(date);
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/** Today's date in IST, "YYYY-MM-DD". */
export function todayKey(now: Date = new Date()): string {
  return toDateKey(now);
}

/** Weekday of an IST date: 0 = Sunday … 6 = Saturday. */
export function weekdayOf(dateKey: string): number {
  const { year, month, day } = requireKey(dateKey);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** The date key `days` days after (negative: before) `dateKey`. */
export function addDays(dateKey: string, days: number): string {
  const { year, month, day } = requireKey(dateKey);
  const shifted = new Date(Date.UTC(year, month - 1, day) + Math.trunc(days) * DAY_MS);
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}

/** The first instant of an IST day. */
export function istStartOfDay(dateKey: string): Date {
  const { year, month, day } = requireKey(dateKey);
  return new Date(Date.UTC(year, month - 1, day) - IST_OFFSET_MS);
}

/** A date key for people, e.g. "16/12/2026" (en-IN), never shifted by the device's timezone. */
export function formatDateKey(dateKey: string, locale = "en-IN", options: Intl.DateTimeFormatOptions = {}): string {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: IST_TIME_ZONE }).format(istStartOfDay(dateKey));
}

/**
 * The IST day an API date value stands for: a "YYYY-MM-DD" key as written, or
 * a timestamp (an older `date` field) by the IST day it falls on. Null when
 * unreadable.
 */
export function dateKeyOf(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (isDateKey(trimmed)) return trimmed;
    if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
      const instant = new Date(trimmed);
      return Number.isNaN(instant.getTime()) ? null : toDateKey(instant);
    }
    return null;
  }
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : toDateKey(value);
  return null;
}

/** Minutes since IST midnight, now. */
export function nowMinutesIST(now: Date = new Date()): number {
  const { hour, minute } = istParts(now);
  return hour * 60 + minute;
}

/** The IST clock as "HH:MM", now. */
export function nowSlotIST(now: Date = new Date()): string {
  const minutes = nowMinutesIST(now);
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
}
