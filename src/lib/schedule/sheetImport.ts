/**
 * The daily Excel sheet in the import screen: which file was picked, which tab
 * to read, and how the sheet's cells and labels are shown. Pure; drawn by
 * ScheduleImportFlow and ScheduleImportReviewPanel.
 *
 * The server reads the workbook (`POST /schedule/import-excel`, central-be
 * services/schedule/scheduleExcelImport.ts). The shapes here are its answer.
 */
import { formatDateKey } from "../istDate";
import { normalizeLabel } from "./aliases";

/** The largest workbook the API takes. */
export const WORKBOOK_MAX_BYTES = 10 * 1024 * 1024;
export const PHOTO_MAX_BYTES = 20 * 1024 * 1024;

const PHOTO_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const PHOTO_ENDING = /\.(?:jpe?g|png|webp)$/i;

export interface SheetViewCell {
  /** "C7", or "C7:D7" for a merged cell. */
  ref: string;
  text: string;
  colSpan?: number;
  rowSpan?: number;
  /** A date, a time or a batch label, not a class. */
  head?: boolean;
}

/** The tab as a table: what the file looks like, without its hidden rows and columns. */
export interface SheetView {
  tab: string;
  /** Column letters, left to right. */
  columns: string[];
  rows: { number: number; cells: SheetViewCell[] }[];
}

/** Teacher id → the subject a class of theirs is given when none is written. */
export type DefaultSubjects = Record<string, { subject: string; subjectId: string }>;

/** What the review keeps of the workbook beside the rows themselves. */
export interface ImportedSheet {
  fileName: string;
  tab: string;
  view: SheetView;
  defaultSubjects: DefaultSubjects;
}

export interface SheetTab {
  name: string;
  /** Every date in the tab, "YYYY-MM-DD". */
  dates: string[];
  batchLabels: string[];
}

/** The server could not tell which tab is the day's, so the admin picks. */
export interface TabChoice {
  reason: "no-match" | "several-match" | "mixed-dates";
  tabs: SheetTab[];
}

export type ImportFile = { kind: "photo" | "excel"; error?: undefined } | { kind?: undefined; error: string };

/** Which import a picked file is for, or why it cannot be used. */
export function importFile(file: { name?: string; type?: string; size: number }): ImportFile {
  const name = file.name ?? "";
  if (/\.xlsx$/i.test(name)) {
    return file.size > WORKBOOK_MAX_BYTES
      ? { error: "This workbook is larger than 10 MB. Copy the day's tab into a new workbook and upload that." }
      : { kind: "excel" };
  }
  if (/\.(?:xls|xlsm|xlsb|csv|ods)$/i.test(name)) {
    return { error: 'Only .xlsx workbooks can be read. Open the file in Excel, save it as "Excel Workbook (.xlsx)" and upload that.' };
  }
  if (PHOTO_TYPES.includes(file.type ?? "") || PHOTO_ENDING.test(name)) {
    return file.size > PHOTO_MAX_BYTES ? { error: "Image too large. Maximum size is 20MB." } : { kind: "photo" };
  }
  return { error: "Unsupported file. Upload the day's Excel sheet (.xlsx), or a JPG, PNG or WEBP photo of it." };
}

/** "16-12-2026!C7:D7" → "C7:D7"; "" for a row that came from no cell. */
export function cellRef(sourceCell: string | undefined): string {
  return sourceCell ? sourceCell.slice(sourceCell.lastIndexOf("!") + 1) : "";
}

/** "Wed, 16 Dec 2026" */
export function dayLabel(dateKey: string): string {
  return formatDateKey(dateKey, "en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

/** What the admin is asked when they have to pick a tab. */
export function tabQuestion(reason: TabChoice["reason"], dateKey: string): string {
  const day = dayLabel(dateKey);
  if (reason === "several-match") return `More than one tab is dated ${day}. Which one is the final schedule?`;
  if (reason === "mixed-dates") {
    return `The tab dated ${day} also has a table with another date. Check it in the file, then pick the tab to read all of it as ${day}.`;
  }
  return `No tab in this workbook is dated ${day}. Change the date above, or pick the tab that holds that day's schedule.`;
}

/** "18 classes read from 9 batch rows and 5 time slots. 4 cells say there is no class." */
export function sheetFound(summary: {
  entries: number;
  rowLabels: number;
  timeColumns: number;
  offCells: number;
}): string {
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  if (!summary.entries) return "No classes: every cell in this tab is empty or says there is no class.";
  return [
    `${count(summary.entries, "class", "classes")} read from ${count(summary.rowLabels, "batch row", "batch rows")} and ${count(summary.timeColumns, "time slot", "time slots")}.`,
    ...(summary.offCells ? [`${count(summary.offCells, "cell says", "cells say")} there is no class.`] : []),
  ].join(" ");
}

/** The parts of a row that say which line of the sheet it is on. */
export interface SheetLine {
  classLevel: string;
  batch?: string;
  batches?: string[];
  sourceCell?: string;
  source?: { rowLabel?: string };
}

/** Every batch a row is for, tolerating the older single-value shape. */
export function batchesOf(row: Pick<SheetLine, "batch" | "batches">): string[] {
  const names = [...(row.batches ?? []), row.batch];
  return Array.from(new Set(names.map((name) => (name ?? "").trim()).filter(Boolean)));
}

/** The batch label the sheet gives a row, as printed. */
export function sheetLabelOf(row: SheetLine): string {
  return row.sourceCell ? (row.source?.rowLabel ?? "").trim() : "";
}

/**
 * Rows shown and settled together. For a sheet that is the rows of one printed
 * label, whatever batch is picked for it: two unknown labels of one class are
 * two questions, and answering one must not move its rows into another group.
 */
export function groupKeyOf(row: SheetLine): string {
  if (row.sourceCell) {
    return `label|${normalizeLabel(sheetLabelOf(row)) || `line ${cellRef(row.sourceCell).match(/\d+/)?.[0]}`}`;
  }
  return `${row.classLevel}|${batchesOf(row).join("+")}`;
}

export function groupTitleOf(row: SheetLine): string {
  const names = batchesOf(row);
  const placed = `Class ${row.classLevel || "?"}${names.length ? ` ${names.join(" + ")}` : ""}`;
  if (!row.sourceCell) return placed;
  return sheetLabelOf(row) || `No batch written (row ${cellRef(row.sourceCell).match(/\d+/)?.[0]})`;
}
