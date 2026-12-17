/**
 * A date's daily schedule as the API describes it (`/schedule/days`, central-be
 * services/schedule/scheduleDays.ts): whether it is published and by whom, the
 * draft being worked on, what publishing would change, and its versions.
 * Reading and wording only; drawn by the Schedule page and the import screen.
 */
import { IST_TIME_ZONE, isDateKey } from "../istDate";
import type { ImportedSheet } from "./sheetImport";

export type SendRequest = (path: string, options?: { method?: string; body?: string }) => Promise<unknown>;

export interface DaySource {
  type: "excel" | "photo" | "manual";
  fileName?: string;
  sheetName?: string;
  fileHash?: string;
}

/** What was found in the sheet or the photo, said above the rows. */
export interface ReadSummary {
  sections: number;
  rowLabels: number;
  timeColumns: number;
  populatedCells: number;
  offCells: number;
  rejectedCells: number;
  entries: number;
  needsReview: number;
  resolved: number;
}

/** Kept with a draft, beside its rows: what they are compared with on screen. */
export interface DraftReview {
  /** The tab that was read. Absent for a photo. */
  sheet?: ImportedSheet;
  imageUrl?: string;
  warnings?: string[];
  summary?: ReadSummary | null;
  rejectedCount?: number;
  /** The server judged the photo's reading too thin to trust. */
  incomplete?: boolean;
}

export interface DayStatus {
  dateKey: string;
  status: "draft" | "published" | null;
  /** 0 while published: classes from before versions were kept. */
  publishedVersion: number;
  publishedAt: string | null;
  publishedBy: string;
  draft: { updatedAt: string; updatedBy: string; source: DaySource; errors: number } | null;
}

export interface ChangeCounts {
  added: number;
  changed: number;
  removed: number;
  unchanged?: number;
}

/** A message as it will be sent. */
export interface DayMessage {
  title: string;
  lines: string[];
}

/** What publishing the draft, or restoring a version, would do. */
export interface DayPreview<Issue = unknown> {
  firstPublish: boolean;
  publishedVersion: number;
  valid: boolean;
  issues: Issue[];
  draftUpdatedAt: string | null;
  changed: boolean;
  summary: ChangeCounts | null;
  messages: {
    batches: (DayMessage & { classLevel: string; batch: string; label: string })[];
    teachers: (DayMessage & { teacherId: string; name: string })[];
  };
}

export interface DayPublished {
  changed: boolean;
  version: number;
  firstPublish: boolean;
  summary: ChangeCounts;
  message: string;
  notified: { batches: string[]; teachers: string[] };
}

export interface DayVersion {
  version: number;
  action: "publish" | "edit" | "clear" | "restore" | "existing";
  restoredFrom: number | null;
  source: DaySource;
  summary: ChangeCounts;
  classes: number;
  publishedAt: string | null;
  publishedBy: string;
}

export const dayPath = (dateKey: string, rest = "") => `/schedule/days/${dateKey}${rest}`;

/** Whether a date is published or being drafted. Null: neither. */
export async function readDayStatus(dateKey: string, send: SendRequest): Promise<DayStatus | null> {
  const days = await send(`/schedule/days?from=${dateKey}&to=${dateKey}`);
  return ((Array.isArray(days) ? days : []) as DayStatus[]).find((day) => day.dateKey === dateKey) ?? null;
}

/** A date an import can be for. A date box passes through year 2, 20 and 202 while 2026 is typed. */
export function isScheduleDate(value: string): boolean {
  return isDateKey(value) && value >= "2020";
}

/** "16 Dec, 5:12 PM", in IST. */
export function momentLabel(iso: string | null | undefined): string {
  const moment = iso ? new Date(iso) : null;
  if (!moment || Number.isNaN(moment.getTime())) return "";
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-US", { ...options, timeZone: IST_TIME_ZONE }).format(moment);
  // Chrome puts a narrow no-break space before "PM".
  const time = part({ hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s/g, " ");
  return `${part({ day: "numeric" })} ${part({ month: "short" })}, ${time}`;
}

const when = (iso: string | null, name: string) =>
  [momentLabel(iso), name ? `by ${name}` : ""].filter(Boolean).join(" ");

/** "Published v3" and "16 Dec, 5:12 PM by Nitesh". */
export function publishedLabel(day: DayStatus | null): { title: string; detail: string } {
  if (day?.status !== "published") {
    return { title: "Not published", detail: "The weekly timetable shows on this date." };
  }
  if (!day.publishedVersion) return { title: "Published", detail: "Saved before versions were kept." };
  return { title: `Published v${day.publishedVersion}`, detail: when(day.publishedAt, day.publishedBy) };
}

/** "from Daily Schedule.xlsx" */
export function sourceLabel(source: DaySource | undefined): string {
  if (source?.type === "manual" || !source) return "";
  return `from ${source.fileName || (source.type === "excel" ? "an Excel sheet" : "a photo")}`;
}

/** "from Daily Schedule.xlsx, saved 16 Dec, 5:20 PM by Asha. 2 to fix." */
export function draftLabel(draft: NonNullable<DayStatus["draft"]>): string {
  const saved = `saved ${when(draft.updatedAt, draft.updatedBy)}`;
  return `${[sourceLabel(draft.source), saved].filter(Boolean).join(", ")}.${draft.errors ? ` ${draft.errors} to fix.` : ""}`;
}

const classes = (n: number) => `${n} ${n === 1 ? "class" : "classes"}`;

/** "3 new, 1 changed, 2 removed" */
export function changeLabel({ added, changed, removed }: ChangeCounts): string {
  const parts = [
    added ? `${added} new` : "",
    changed ? `${changed} changed` : "",
    removed ? `${removed} removed` : "",
  ].filter(Boolean);
  return parts.join(", ") || "No changes";
}

/** What a version was: "Published from Daily Schedule.xlsx", "Version 2 restored". */
export function versionLabel(version: DayVersion): string {
  switch (version.action) {
    case "edit":
      return "Edited by hand";
    case "clear":
      return "Day cleared";
    case "restore":
      return `Version ${version.restoredFrom ?? "?"} restored`;
    case "existing":
      return "Classes saved before versions were kept";
    default:
      return ["Published", sourceLabel(version.source)].filter(Boolean).join(" ");
  }
}

/** "16 Dec, 5:12 PM by Asha · 18 classes · 1 changed" */
export function versionDetail(version: DayVersion): string {
  return [
    when(version.publishedAt, version.publishedBy),
    version.classes ? classes(version.classes) : "no classes",
    version.action === "existing" ? "" : changeLabel(version.summary),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The sentence over the list of changes. */
export function previewSentence(preview: DayPreview): string {
  const { summary, firstPublish } = preview;
  if (!preview.changed || !summary) {
    return "These are exactly the classes already published. Nothing is written and nobody is told.";
  }
  const total = summary.added + summary.changed + (summary.unchanged ?? 0);
  if (!total) {
    return firstPublish
      ? "This date will have no classes. The weekly timetable stops showing on it."
      : "This date will have no classes left. The weekly timetable does not come back for it.";
  }
  return firstPublish
    ? `${classes(total)}. From now on this date shows them and not the weekly timetable.`
    : `${classes(total)} on this date. Only what differs is written, and only the people below are told.`;
}

/** "Published as version 3" and who was told. */
export function publishedSentence(result: DayPublished): string {
  if (!result.changed) return "These classes were already published. Nothing was written and nobody was told.";
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const { batches, teachers } = result.notified;
  const told =
    batches.length || teachers.length
      ? `${count(batches.length, "batch", "batches")} and ${count(teachers.length, "teacher", "teachers")} notified.`
      : "Nobody had to be told.";
  return `${changeLabel(result.summary)}. ${told}`;
}

/** What Clear Day asks first. Null: there is nothing to clear. */
export function clearDayQuestion(day: DayStatus | null, shown: number, dateLabel: string): string | null {
  const published = day?.status === "published" || shown > 0;
  if (published && shown === 0) return null;
  return [
    published
      ? `Clear ${dateLabel}? ${classes(shown)} will be removed from this date, and the weekly timetable will not show in their place.`
      : `Publish ${dateLabel} with no classes? The weekly timetable will not show on this date.`,
    "Other dates are not affected. No notification is sent to students or teachers.",
    published ? "You can bring the classes back from Versions." : "You can undo this by publishing a schedule for the date.",
  ].join("\n\n");
}

/** An API refusal's code ("DRAFT_CHANGED"), or "". */
export function refusalCode(error: unknown): string {
  const data = (error as { data?: { code?: unknown } } | null)?.data;
  return typeof data?.code === "string" ? data.code : "";
}
