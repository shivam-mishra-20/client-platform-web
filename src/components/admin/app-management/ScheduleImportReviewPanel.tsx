"use client";
import { Fragment, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import {
  chooseClass,
  chooseRoom,
  chooseTeachers,
  missingRoomLabel,
  nameTeacher,
  settleUnreadText,
  withDefaultSubject,
} from "@/lib/schedule/importReview";
import {
  answerEverywhere,
  offerStands,
  printedMainTeacher,
  printedRoom,
  rowsStillAsking,
  withOffer,
  withoutOffer,
  type NameOffer,
} from "@/lib/schedule/rememberName";
import { roomName, useScheduleRooms } from "@/lib/schedule/rooms";
import { isScheduleDate } from "@/lib/schedule/scheduleDays";
import {
  batchesOf,
  cellRef,
  groupKeyOf,
  groupTitleOf,
  sheetLabelOf,
  type ImportedSheet,
} from "@/lib/schedule/sheetImport";
import { teachersLabel, type CoTeacher } from "@/lib/schedule/teachers";
import { permissionsDecision, permits } from "@/lib/tenant/access";
import { useTenant } from "@/lib/tenant/context";
import CoTeacherPicker from "./CoTeacherPicker";
import ImportedSheetGrid, { type SheetCellState } from "./ImportedSheetGrid";
import RememberNames from "./RememberNames";
import SheetRowFixes, { fixesNeeded } from "./SheetRowFixes";
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  ExternalLink,
  ImageOff,
  Trash2,
  Plus,
  AlertTriangle,
  Check,
  X,
  ChevronDown,
  ChevronRight,
} from "lucide-react";

export interface ScheduleImportEntry {
  tempId: string;
  classLevel: string;
  classLevelRaw?: string;
  /** An EXISTING batch name, or "". Never text read off the photograph. */
  batch: string;
  /**
   * Every batch this session is for.
   *
   * A class can legitimately run for several batches at once — same teacher,
   * same room, same slot — which the schedule policy treats as one combined
   * session. `batch` stays as the first of these for the queries that still
   * read the single field.
   */
  batches?: string[];
  /** Leftover row text from the image ("jee even"). Diagnostic only. */
  batchHint?: string;
  /** Why the batch is or is not set — see scheduleBatchResolver.ts. */
  batchStatus?:
    | "resolved-single"
    | "resolved-hint"
    | "needs-selection"
    | "no-batches"
    | "unknown-class"
    | "no-org-context"
    // Excel import: the printed label is none of the institute's batches.
    | "unknown-batch";
  /** The organization's real batches for this class. */
  availableBatches?: string[];
  /** Existing batches the hint might mean. Ordering help, never a decision. */
  batchSuggestions?: string[];
  startTimeSlot: string;
  endTimeSlot: string;
  /** Null when the cell has no room, or names one that is not on the list. */
  roomNumber: number | null;
  /** The room as printed, when it is not on the list ("P2"). */
  roomText?: string;
  teacherId: string;
  teacherName: string;
  /** Everyone else teaching it: "Kamal sir/ Soniya ma'am". */
  coTeachers?: CoTeacher[];
  note?: string;
  subject: string;
  /** The organization's subject, when the cell names one. */
  subjectId?: string;
  /** "exam" for a test ("Bio test"). */
  type?: "class" | "exam";
  /** Text in the cell that the server could not place (Excel import). */
  unparsedText?: string;
  /** Where the Excel import read it: "16-12-2026!C7". */
  sourceCell?: string;
  /** What the sheet or photo prints for it. */
  source?: { rowLabel?: string; columnLabel?: string; rawText?: string };
  confidence: "high" | "low";
  needsReview: boolean;
  uncertainFields: string[];
}

export interface ScheduleImportIssue {
  tempId?: string;
  field?: string;
  /** "info" is worth saying (a combined class) but is not a problem. */
  severity: "error" | "warning" | "info";
  /** Which check it comes from. */
  rule?: string;
  message: string;
}

interface BatchOption {
  _id: string;
  name: string;
  classLevels: string[];
}

interface TeacherOption {
  id: string;
  name: string;
}

interface TimeSlotOption {
  start: string;
  end: string;
  label: string;
}

interface ScheduleImportReviewPanelProps {
  imageUrl: string;
  /** The workbook's tab, for an Excel import; shown where the photo would be. */
  sheet: ImportedSheet | null;
  date: string;
  onDateChange: (date: string) => void;
  entries: ScheduleImportEntry[];
  onEntriesChange: Dispatch<SetStateAction<ScheduleImportEntry[]>>;
  issues: ScheduleImportIssue[];
  validating: boolean;
  batches: BatchOption[];
  teachers: TeacherOption[];
  timeSlots: TimeSlotOption[];
  classLevels: string[];
}

const FIELD_LABELS: Record<string, string> = {
  classLevel: "Class unclear",
  batch: "Existing batch selection required",
  teacherName: "Teacher unmatched",
  roomNumber: "Room missing",
  startTimeSlot: "Start time unclear",
  endTimeSlot: "End time unclear",
};

/** A check's name on the row's badge; its full sentence is in the tooltip. */
const RULE_LABELS: Record<string, string> = {
  classRequired: "Class",
  unknownBatch: "Batch",
  batchSelectionRequired: "Batch",
  batchMustExist: "Batch",
  unknownTeacher: "Teacher",
  missingTeacher: "No teacher",
  unknownRoom: "Room",
  roomRange: "Room",
  missingRoom: "No room",
  subjectMissing: "No subject",
  unparsedText: "Unread text",
  timeRequired: "Time",
  timeOrder: "Time",
  roomDoubleBooking: "Room clash",
  teacherDoubleBooking: "Teacher clash",
  duplicateClass: "Same class twice",
  teacherOnLeave: "On leave",
  roomSharedWithoutTeacher: "Room shared",
  teacherSharedWithoutRoom: "Teacher shared",
};

type StatusKind = "valid" | "review" | "conflict";
type FilterKind = "all" | "review" | "conflict";

function to12h(hhmm: string): string {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || "—";
  const [hStr, m] = hhmm.split(":");
  const h = Number(hStr);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${period}`;
}

/** "3:30 – 4:30 PM"; "11:30 AM – 12:30 PM" when the two differ. Fits beside the sheet's Cell column. */
function timeRange(start: string, end: string): string {
  const from = to12h(start);
  const to = to12h(end);
  return `${from.slice(-3) === to.slice(-3) ? from.slice(0, -3) : from} – ${to}`;
}

function newBlankEntry(defaultClassLevel: string): ScheduleImportEntry {
  return {
    tempId: `row-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    classLevel: defaultClassLevel,
    batch: "",
    batches: [],
    startTimeSlot: "",
    endTimeSlot: "",
    roomNumber: null,
    teacherId: "",
    teacherName: "",
    coTeachers: [],
    type: "class",
    note: "",
    subject: "",
    confidence: "high",
    needsReview: false,
    uncertainFields: [],
  };
}

export default function ScheduleImportReviewPanel({
  imageUrl,
  sheet,
  date,
  onDateChange,
  entries,
  onEntriesChange,
  issues,
  validating,
  batches,
  teachers,
  timeSlots,
  classLevels,
}: ScheduleImportReviewPanelProps) {
  // A year passes through 0002 and 0020 while it is typed; those are not used.
  const [typedDate, setTypedDate] = useState(date);
  useEffect(() => setTypedDate(date), [date]);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [filter, setFilter] = useState<FilterKind>("all");
  const [groupFilter, setGroupFilter] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<{ tempId: string; field: string } | null>(null);
  // The institute's switched-on rooms (Manage Rooms), not a fixed 1–11.
  const { rooms: scheduleRooms } = useScheduleRooms();
  const roomChoices = scheduleRooms.filter((room) => room.active);

  // Excel import: the cell being looked at, in the sheet and in the table, and
  // the unknown names just settled, which can be remembered for the next sheet.
  const fromSheet = sheet !== null;
  const [activeRef, setActiveRef] = useState("");
  const [rowToShow, setRowToShow] = useState<{ ref: string } | null>(null);
  const [offers, setOffers] = useState<NameOffer[]>([]);
  const tableRef = useRef<HTMLDivElement>(null);
  const tenant = useTenant();
  const canNameBatches = permits(permissionsDecision(tenant.context?.permissions, ["batches.manage"]));

  // After the filters have let the row back in.
  useEffect(() => {
    if (!rowToShow) return;
    tableRef.current
      ?.querySelector(`[data-cell="${CSS.escape(rowToShow.ref)}"]`)
      ?.scrollIntoView({ block: "center" });
  }, [rowToShow]);

  const issuesByTempId = useMemo(() => {
    const map = new Map<string, ScheduleImportIssue[]>();
    for (const issue of issues) {
      if (!issue.tempId) continue;
      const list = map.get(issue.tempId) || [];
      list.push(issue);
      map.set(issue.tempId, list);
    }
    return map;
  }, [issues]);

  const generalIssues = issues.filter((i) => !i.tempId);

  const statusOf = (e: ScheduleImportEntry): StatusKind => {
    const rowIssues = issuesByTempId.get(e.tempId) || [];
    if (rowIssues.some((i) => i.severity === "error")) return "conflict";
    if (e.needsReview || rowIssues.some((i) => i.severity === "warning")) return "review";
    return "valid";
  };

  const summary = useMemo(() => {
    let valid = 0;
    let review = 0;
    let conflict = 0;
    for (const e of entries) {
      const s = statusOf(e);
      if (s === "conflict") conflict++;
      else if (s === "review") review++;
      else valid++;
    }
    return { total: entries.length, valid, review, conflict };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, issuesByTempId]);

  const groupOptions = useMemo(() => {
    const seen = new Map<string, string>();
    entries.forEach((e) => {
      if (!seen.has(groupKeyOf(e))) seen.set(groupKeyOf(e), groupTitleOf(e));
    });
    return Array.from(seen.entries());
  }, [entries]);

  const groups = useMemo(() => {
    const map = new Map<string, { label: string; rows: ScheduleImportEntry[] }>();
    entries.forEach((e) => {
      const status = statusOf(e);
      if (filter === "review" && status !== "review") return;
      if (filter === "conflict" && status !== "conflict") return;
      const key = groupKeyOf(e);
      if (groupFilter && key !== groupFilter) return;
      if (!map.has(key)) map.set(key, { label: groupTitleOf(e), rows: [] });
      map.get(key)!.rows.push(e);
    });
    for (const g of map.values()) {
      g.rows.sort((a, b) => a.startTimeSlot.localeCompare(b.startTimeSlot));
    }
    return Array.from(map.entries());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, filter, groupFilter, issuesByTempId]);

  // Each cell of the sheet that became a class, by its worst row.
  const cellStates = useMemo(() => {
    const worst: Record<SheetCellState, number> = { valid: 0, review: 1, conflict: 2 };
    const states = new Map<string, SheetCellState>();
    for (const e of entries) {
      const ref = cellRef(e.sourceCell);
      if (!ref) continue;
      const status = statusOf(e);
      const known = states.get(ref);
      if (!known || worst[status] > worst[known]) states.set(ref, status);
    }
    return states;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, issuesByTempId]);

  /** A cell was clicked in the sheet: find its row, whatever is filtered out or folded away. */
  function showRowOf(ref: string) {
    setFilter("all");
    setGroupFilter("");
    setCollapsed(new Set());
    setActiveRef(ref);
    setRowToShow({ ref });
  }

  function updateEntry(tempId: string, patch: Partial<ScheduleImportEntry>) {
    onEntriesChange((current) => current.map((e) => (e.tempId === tempId ? { ...e, ...patch } : e)));
  }

  function removeEntry(tempId: string) {
    onEntriesChange((current) => current.filter((e) => e.tempId !== tempId));
  }

  /** Offer to remember what an unknown name on the sheet turned out to be. */
  function offerName(offer: NameOffer) {
    if (fromSheet) setOffers((current) => withOffer(current, offer));
  }

  function pickRoom(entry: ScheduleImportEntry, roomNumber: number | null) {
    const printed = printedRoom(entry, offers);
    updateEntry(entry.tempId, chooseRoom(entry, roomNumber));
    if (printed && roomNumber !== null) {
      offerName({
        kind: "room",
        printed,
        targetId: String(roomNumber),
        targetName: roomName(scheduleRooms, roomNumber),
        tempId: entry.tempId,
      });
    }
  }

  function offerTeacher(entry: ScheduleImportEntry, printed: string, teacher: TeacherOption) {
    if (!printed) return;
    offerName({ kind: "teacher", printed, targetId: teacher.id, targetName: teacher.name, tempId: entry.tempId });
  }

  function pickMainTeacher(entry: ScheduleImportEntry, teacherId: string) {
    const teacher = teachers.find((t) => t.id === teacherId);
    const changed = { ...entry, ...chooseTeachers(entry, { teacherId, teacherName: teacher?.name ?? "" }) };
    updateEntry(entry.tempId, withDefaultSubject(changed, sheet?.defaultSubjects));
    if (teacher) offerTeacher(entry, printedMainTeacher(entry, offers), teacher);
  }

  function pickUnknownTeacher(entry: ScheduleImportEntry, printed: string, teacher: TeacherOption | null) {
    const changed = { ...entry, ...nameTeacher(entry, printed, teacher) };
    updateEntry(entry.tempId, withDefaultSubject(changed, sheet?.defaultSubjects));
    if (teacher) offerTeacher(entry, printed, teacher);
  }

  function pickClass(rows: ScheduleImportEntry[], classLevel: string) {
    const picked = new Set(rows.map((r) => r.tempId));
    const available = batchNamesForClass(classLevel);
    onEntriesChange((current) =>
      current.map((e) => (picked.has(e.tempId) ? { ...e, ...chooseClass(e, classLevel, available) } : e))
    );
  }

  /** The class has no batches, so the sheet's line is for everyone in it. */
  function setWholeClass(rows: ScheduleImportEntry[], on: boolean) {
    rows.forEach((r) => updateEntry(r.tempId, { batchStatus: on ? "no-batches" : "unknown-batch" }));
  }

  function batchNamesForClass(classLevel: string): string[] {
    return Array.from(
      new Set(batches.filter((b) => b.classLevels.includes(classLevel)).map((b) => b.name))
    );
  }

  /** The EXISTING batches offerable for a row — server list first, page list as fallback. */
  function batchOptionsFor(entry: ScheduleImportEntry): string[] {
    return entry.availableBatches && entry.availableBatches.length
      ? entry.availableBatches
      : batchNamesForClass(entry.classLevel);
  }

  /**
   * Set the batch selection for every row in a group.
   *
   * `batch` is kept as the first selected name because a lot of existing code —
   * queries, indexes, the student audience clause — still reads the single
   * field; `batches` is the real answer. Choosing at least one also clears the
   * row's `batch` review flag, so the badge stops demanding a selection the
   * admin has just made.
   */
  function setGroupBatches(rows: ScheduleImportEntry[], names: string[]) {
    const selected = Array.from(new Set(names.map((n) => n.trim()).filter(Boolean)));
    const [first] = rows;
    if (first?.batchStatus === "unknown-batch" && selected.length === 1) {
      const named = batches.filter((b) => b.name === selected[0]);
      const batch = named.find((b) => b.classLevels.includes(first.classLevel)) ?? named[0];
      const printed = sheetLabelOf(first);
      if (batch && printed && canNameBatches) {
        offerName({ kind: "batch", printed, targetId: batch._id, targetName: batch.name, tempId: first.tempId });
      }
    }
    onEntriesChange((current) =>
      current.map((e) => {
        if (!rows.some((r) => r.tempId === e.tempId)) return e;
        const uncertain = selected.length
          ? e.uncertainFields.filter((f) => f !== "batch")
          : Array.from(new Set([...e.uncertainFields, "batch"]));
        return {
          ...e,
          batches: selected,
          batch: selected[0] || "",
          uncertainFields: uncertain,
          needsReview: uncertain.length > 0,
        };
      })
    );
  }

  function toggleGroup(key: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const cellBtn =
    "w-full text-left px-2 py-1 rounded hover:bg-slate-100 truncate transition-colors";
  const inputCls =
    "w-full px-1.5 py-0.5 rounded border border-emerald-400 text-[13px] focus:ring-2 focus:ring-emerald-500/20 outline-none";

  function StatusBadge({ entry }: { entry: ScheduleImportEntry }) {
    const status = statusOf(entry);
    const rowIssues = issuesByTempId.get(entry.tempId) || [];
    const reasons = [
      ...rowIssues.filter((i) => i.severity !== "info").map((i) => i.message),
      ...entry.uncertainFields.map((f) => FIELD_LABELS[f] || f),
    ];
    const title = reasons.join("\n") || "Looks good";

    // "Room", and how many other checks the row has open: "Room +1".
    const labelOf = (severity: "error" | "warning", fallback: string) => {
      const labels = Array.from(
        new Set(
          rowIssues.filter((i) => i.severity === severity).map((i) => RULE_LABELS[i.rule ?? ""] ?? fallback)
        )
      );
      return `${labels[0] ?? fallback}${labels.length > 1 ? ` +${labels.length - 1}` : ""}`;
    };

    if (status === "conflict") {
      const short = rowIssues.find((i) => i.severity === "error")?.field;
      return (
        <span
          title={title}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded cursor-help"
        >
          <X className="w-3 h-3 shrink-0" />
          {fromSheet
            ? labelOf("error", "Conflict")
            : short === "teacherId"
              ? "Teacher"
              : short === "roomNumber"
                ? "Room"
                : "Conflict"}
        </span>
      );
    }
    if (status === "review") {
      const first =
        entry.uncertainFields[0] ??
        (!fromSheet && rowIssues.find((i) => i.severity === "warning")?.field === "roomNumber" ? "roomNumber" : undefined);
      return (
        <span
          title={title}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded cursor-help"
        >
          <AlertTriangle className="w-3 h-3 shrink-0" />
          {first
            ? (FIELD_LABELS[first] || first).replace(/ unclear| unmatched/, "")
            : fromSheet
              ? labelOf("warning", "Review")
              : "Review"}
        </span>
      );
    }
    return (
      <span title={title} className="inline-flex items-center text-emerald-600">
        <Check className="w-3.5 h-3.5" />
      </span>
    );
  }

  /** "Combined class with Class 9 ICSE…", or "" for a class on its own. */
  const combinedWith = (entry: ScheduleImportEntry) =>
    (issuesByTempId.get(entry.tempId) ?? [])
      .filter((i) => i.severity === "info")
      .map((i) => i.message)
      .join("\n");

  const columnCount = fromSheet ? 8 : 7;

  /** Which class and batches a group's rows are for, changed for all of them at once. */
  function groupControls(rows: ScheduleImportEntry[]) {
    const [first] = rows;
    if (!first) return null;
    const options = batchOptionsFor(first);
    const selected = batchesOf(first);
    const label = sheetLabelOf(first);
    const unknownLabel =
      first.batchStatus === "unknown-batch" &&
      selected.length === 0 &&
      (label !== "" || options.length > 0 || !first.classLevel);

    return (
      <tr>
        <td colSpan={columnCount} className="px-3 py-1">
          <div className="flex flex-wrap items-center gap-2">
            {unknownLabel && (
              <span className="basis-full text-[12px] text-red-700">
                <AlertTriangle className="mr-1.5 inline h-3 w-3" aria-hidden="true" />
                {label
                  ? `“${label}” is not one of your batches or their short names. `
                  : "The sheet has no batch on this row. "}
                {first.classLevel ? "Choose the batch." : "Choose the class, then the batch."}
              </span>
            )}
            <span className="text-[11px] text-slate-400">Class/Batch:</span>
            <select
              value={first.classLevel || ""}
              onChange={(e) => pickClass(rows, e.target.value)}
              aria-label="Class"
              className="px-1.5 py-0.5 rounded border border-slate-200 text-[12px]"
            >
              <option value="">Class…</option>
              {classLevels.map((c) => (
                <option key={c} value={c}>
                  Class {c}
                </option>
              ))}
            </select>
            {/* ── Multi-select, because a class can run for SEVERAL batches
                at once ──────────────────────────────────────────────────
                Two batches sharing a teacher, room and slot is one combined
                session, which the schedule policy already treats as valid. A
                dropdown could only ever express one, so the options are
                toggles: each click adds or removes a batch, and the current
                selection is visible without opening anything.

                EXISTING batches only. The server sends this organization's
                list for the class; the Batch records loaded by the page are
                the fallback. A name in neither — such as text read off the
                photograph — is never offered. */}
            {options.length > 0 ? (
              <span className="inline-flex flex-wrap items-center gap-1">
                {options.map((n) => {
                  const on = selected.includes(n);
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setGroupBatches(rows, on ? selected.filter((b) => b !== n) : [...selected, n])
                      }
                      className={`px-2 py-0.5 rounded-full border text-[12px] transition-colors ${
                        on
                          ? "bg-emerald-600 border-emerald-600 text-white"
                          : "bg-white border-slate-200 text-slate-600 hover:border-emerald-400"
                      }`}
                    >
                      {on ? "✓ " : ""}
                      {n}
                      {!on && first.batchSuggestions?.[0] === n ? " · likely" : ""}
                    </button>
                  );
                })}
                {selected.length > 1 && (
                  <span className="text-[11px] text-emerald-700 font-medium">
                    combined session · {selected.length} batches
                  </span>
                )}
              </span>
            ) : fromSheet && first.classLevel && label ? (
              // A label that is not a batch needs an answer even here.
              <button
                type="button"
                aria-pressed={first.batchStatus === "no-batches"}
                onClick={() => setWholeClass(rows, first.batchStatus !== "no-batches")}
                className={`px-2 py-0.5 rounded-full border text-[12px] transition-colors ${
                  first.batchStatus === "no-batches"
                    ? "bg-emerald-600 border-emerald-600 text-white"
                    : "bg-white border-slate-200 text-slate-600 hover:border-emerald-400"
                }`}
              >
                {first.batchStatus === "no-batches" ? "✓ " : ""}Everyone in class {first.classLevel} (it has no batches)
              </button>
            ) : (
              <span className="text-[11px] text-slate-400">
                {first.classLevel || !fromSheet ? "no batches configured for this class" : ""}
              </span>
            )}
            <span className="text-[11px] text-slate-300">
              applies to all {rows.length} rows in this group
            </span>
            {/* The photo's own words, shown as evidence and never as an
                option. A sheet's are the group's heading. */}
            {first.batchHint && !fromSheet ? (
              <span className="text-[11px] text-slate-400">photo said &ldquo;{first.batchHint}&rdquo;</span>
            ) : null}
            {first.batchStatus === "needs-selection" && selected.length === 0 ? (
              <span className="text-[11px] font-medium text-amber-700">Existing batch selection required</span>
            ) : null}
            {/* Only when there is genuinely nothing to pick from. The server
                could not supply this organization's list, but the Batch
                records the page already loaded are a valid fallback —
                announcing "unavailable" above a populated list of batches
                contradicts what the admin can plainly see. */}
            {first.batchStatus === "no-org-context" && options.length === 0 ? (
              <span className="text-[11px] text-slate-400">
                batch list unavailable — sign in with an organization to assign
              </span>
            ) : null}
          </div>
        </td>
      </tr>
    );
  }

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Compact sticky header */}
      <div className="shrink-0 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 border-b border-slate-200 bg-white">
        {/* A sheet is read for the day that was chosen, so the day is not
            changed here: the tab would be another day's. */}
        {!fromSheet && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Date</span>
            <input
              type="date"
              value={typedDate}
              onChange={(e) => {
                setTypedDate(e.target.value);
                if (isScheduleDate(e.target.value)) onDateChange(e.target.value);
              }}
              className="px-2 py-1 rounded border border-slate-300 text-[13px] focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
          </div>
        )}
        <div className="flex items-center gap-3 text-[13px]">
          <span className="font-semibold text-slate-800">{summary.total} entries</span>
          <span className="text-emerald-600">{summary.valid} valid</span>
          {summary.review > 0 && <span className="text-amber-600">{summary.review} review</span>}
          {summary.conflict > 0 && (
            <span className="text-red-600">
              {summary.conflict} {fromSheet ? "to fix" : "conflict"}
            </span>
          )}
          {validating && <span className="text-slate-400">checking…</span>}
        </div>
      </div>

      {generalIssues.length > 0 && (
        <div className="shrink-0 px-4 py-1.5 space-y-1 border-b border-slate-200">
          {generalIssues.map((issue, idx) => (
            <div
              key={idx}
              className={`text-[12px] px-2 py-1 rounded ${
                issue.severity === "error"
                  ? "bg-red-50 text-red-700 border border-red-200"
                  : "bg-amber-50 text-amber-700 border border-amber-200"
              }`}
            >
              {issue.message}
            </div>
          ))}
        </div>
      )}

      {/* Split workspace */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* LEFT — original image, or the sheet itself */}
        <div
          className={`lg:w-[45%] lg:border-r border-slate-200 flex flex-col bg-slate-50 min-h-[220px] shrink-0 ${
            // Stacked on a small screen, the sheet scrolls in its own box.
            fromSheet ? "max-h-[38%] lg:max-h-none" : ""
          }`}
        >
          <div className="shrink-0 flex items-center justify-between px-3 py-1.5 border-b border-slate-200 bg-white">
            {sheet ? (
              <span className="truncate text-[12px] text-slate-500" title={`${sheet.fileName}, tab "${sheet.tab}"`}>
                <span className="font-semibold text-slate-700">{sheet.tab}</span>
                {sheet.fileName ? ` · ${sheet.fileName}` : ""}
              </span>
            ) : (
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                Original upload
              </span>
            )}
            {/* Keeping the original is optional — the server skips it when the
                session carries no organization, and says so in `warnings`. The
                zoom controls have nothing to act on then, so they are hidden
                rather than left as dead buttons over a broken image. */}
            {imageUrl && (
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => { setFitWidth(false); setZoom((z) => Math.max(0.25, z - 0.25)); }}
                  className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                  title="Zoom out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => { setFitWidth(false); setZoom((z) => Math.min(5, z + 0.25)); }}
                  className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                  title="Zoom in"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => { setFitWidth(true); setZoom(1); }}
                  className={`p-1.5 rounded hover:bg-slate-100 ${fitWidth ? "text-emerald-600" : "text-slate-600"}`}
                  title="Fit to width"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
                <a
                  href={imageUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                  title="Open original in new tab"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            )}
          </div>
          <div className="flex-1 overflow-auto p-2">
            {sheet ? (
              <ImportedSheetGrid view={sheet.view} states={cellStates} activeRef={activeRef} onPick={showRowOf} />
            ) : imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imageUrl}
                alt="Uploaded timetable"
                className={fitWidth ? "w-full h-auto" : "max-w-none"}
                style={fitWidth ? undefined : { width: `${zoom * 100}%` }}
              />
            ) : (
              <div className="h-full min-h-[180px] flex flex-col items-center justify-center gap-1.5 text-center px-4">
                <ImageOff className="w-6 h-6 text-slate-300" />
                <p className="text-xs font-medium text-slate-500">Original not saved</p>
                <p className="text-[11px] text-slate-400 max-w-[240px]">
                  The extracted classes on the right are complete — you just can&apos;t
                  compare them against the photo here.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT — extracted schedule */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          <div className="shrink-0 flex flex-wrap items-center gap-2 px-3 py-2 border-b border-slate-200 bg-white">
            <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden">
              {(["all", "review", "conflict"] as FilterKind[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`px-2.5 py-1 text-[12px] font-medium capitalize transition-colors ${
                    filter === f ? "bg-emerald-600 text-white" : "bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {f === "all" ? "All" : f === "review" ? "Needs review" : fromSheet ? "Must fix" : "Conflicts"}
                </button>
              ))}
            </div>
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="px-2 py-1 rounded border border-slate-200 text-[12px] focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            >
              <option value="">All classes</option>
              {groupOptions.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {fromSheet && (
            <RememberNames
              offers={offers.filter((offer) => offerStands(offer, entries))}
              alsoIn={(offer) => rowsStillAsking(entries, offer)}
              onRemembered={(offer) => {
                onEntriesChange((current) => answerEverywhere(current, offer, sheet?.defaultSubjects));
                setOffers((current) => withoutOffer(current, offer));
              }}
              onDismiss={(offer) => setOffers((current) => withoutOffer(current, offer))}
            />
          )}

          <div ref={tableRef} className="flex-1 overflow-auto">
            {groups.length === 0 ? (
              <div className="text-center text-slate-500 py-12 text-sm">
                {entries.length === 0
                  ? 'No entries yet. Use "Add row" below to add one manually.'
                  : "No entries match this filter."}
              </div>
            ) : (
              // Fixed widths: long subjects and notes are cut short, so Status stays in view.
              <table className="w-full min-w-[700px] table-fixed text-[13px] border-collapse">
                <thead className="sticky top-0 bg-slate-50 z-10">
                  <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                    {fromSheet && <th className="font-semibold pl-3 pr-1 py-1.5 w-[8%]">Cell</th>}
                    <th className={`font-semibold px-3 py-1.5 ${fromSheet ? "w-[18%]" : "w-[21%]"}`}>Time</th>
                    <th className="font-semibold px-2 py-1.5 w-[19%]">Teacher</th>
                    <th className={`font-semibold px-2 py-1.5 ${fromSheet ? "w-[13%]" : "w-[14%]"}`}>Room</th>
                    <th className={`font-semibold px-2 py-1.5 ${fromSheet ? "w-[15%]" : "w-[16%]"}`}>Subject</th>
                    <th className={`font-semibold px-2 py-1.5 ${fromSheet ? "w-[8%]" : "w-[10%]"}`}>Note</th>
                    <th className="font-semibold px-2 py-1.5 w-[15%]">Status</th>
                    <th className={fromSheet ? "w-[4%]" : "w-[5%]"} />
                  </tr>
                </thead>
                <tbody>
                  {groups.map(([key, group]) => {
                    const isCollapsed = collapsed.has(key);
                    return (
                      <Fragment key={key}>
                        <tr className="bg-slate-100/70">
                          <td colSpan={columnCount} className="px-2 py-1">
                            <button
                              type="button"
                              onClick={() => toggleGroup(key)}
                              className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-emerald-700"
                            >
                              {isCollapsed ? (
                                <ChevronRight className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                              {group.label}
                              {fromSheet && batchesOf(group.rows[0]).length > 0 && sheetLabelOf(group.rows[0]) && (
                                <span className="font-normal text-slate-500">
                                  → Class {group.rows[0].classLevel} {batchesOf(group.rows[0]).join(" + ")}
                                </span>
                              )}
                              <span className="ml-1 font-normal text-slate-400">
                                ({group.rows.length})
                              </span>
                            </button>
                          </td>
                        </tr>
                        {/* On a sheet the batch comes first: a label nobody
                            knows is settled once, for all its rows. */}
                        {!isCollapsed && fromSheet && groupControls(group.rows)}
                        {!isCollapsed &&
                          group.rows.map((entry) => {
                            const isEditing = (f: string) =>
                              editing?.tempId === entry.tempId && editing.field === f;
                            const status = statusOf(entry);
                            const ref = cellRef(entry.sourceCell);
                            const rowIssues = issuesByTempId.get(entry.tempId) ?? [];
                            const hasFixes = fromSheet && fixesNeeded(entry, rowIssues);
                            const tint =
                              ref && ref === activeRef
                                ? "bg-sky-50"
                                : status === "conflict"
                                  ? "bg-red-50/40"
                                  : status === "review"
                                    ? "bg-amber-50/30"
                                    : "";

                            return (
                              <Fragment key={entry.tempId}>
                              <tr
                                data-cell={ref || undefined}
                                onClick={fromSheet ? () => setActiveRef(ref) : undefined}
                                className={`${hasFixes ? "" : "border-b border-slate-100"} hover:bg-slate-50/70 ${tint}`}
                              >
                                {/* Where the sheet says it */}
                                {fromSheet && (
                                  <td className="pl-3 pr-1 py-1 align-middle">
                                    {ref ? (
                                      <button
                                        type="button"
                                        onClick={() => setActiveRef(ref)}
                                        className="rounded px-1 text-[11px] text-slate-500 hover:bg-sky-100 hover:text-sky-800"
                                        title={`Cell ${ref}: “${entry.source?.rawText ?? ""}”`}
                                      >
                                        {ref}
                                      </button>
                                    ) : (
                                      <span className="px-1 text-[11px] text-slate-300" title="Added here">
                                        new
                                      </span>
                                    )}
                                  </td>
                                )}

                                {/* Time */}
                                <td className={`${fromSheet ? "px-1" : "px-3"} py-1 align-middle`}>
                                  {isEditing("time") ? (
                                    <div className="space-y-1">
                                      <div className="flex items-center gap-1">
                                        <input
                                          type="time"
                                          autoFocus
                                          value={entry.startTimeSlot}
                                          onChange={(e) =>
                                            updateEntry(entry.tempId, { startTimeSlot: e.target.value })
                                          }
                                          className={inputCls}
                                        />
                                        <input
                                          type="time"
                                          value={entry.endTimeSlot}
                                          onChange={(e) =>
                                            updateEntry(entry.tempId, { endTimeSlot: e.target.value })
                                          }
                                          className={inputCls}
                                        />
                                      </div>
                                      {timeSlots.length > 0 && (
                                        <select
                                          value=""
                                          onChange={(e) => {
                                            const slot = timeSlots.find((s) => s.start === e.target.value);
                                            if (slot) {
                                              updateEntry(entry.tempId, {
                                                startTimeSlot: slot.start,
                                                endTimeSlot: slot.end,
                                              });
                                            }
                                            setEditing(null);
                                          }}
                                          onBlur={() => setEditing(null)}
                                          className="w-full px-1.5 py-0.5 rounded border border-slate-200 text-[11px] text-slate-500"
                                        >
                                          <option value="">Pick a known slot…</option>
                                          {timeSlots.map((s) => (
                                            <option key={s.start} value={s.start}>
                                              {s.label}
                                            </option>
                                          ))}
                                        </select>
                                      )}
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setEditing({ tempId: entry.tempId, field: "time" })}
                                      className={cellBtn}
                                      title={`${to12h(entry.startTimeSlot)} – ${to12h(entry.endTimeSlot)}`}
                                    >
                                      {fromSheet
                                        ? timeRange(entry.startTimeSlot, entry.endTimeSlot)
                                        : `${to12h(entry.startTimeSlot)} – ${to12h(entry.endTimeSlot)}`}
                                    </button>
                                  )}
                                </td>

                                {/* Teacher */}
                                <td className="px-2 py-1 align-middle">
                                  {isEditing("teacher") ? (
                                    // Closes when focus leaves the whole group, not one of its controls.
                                    <div
                                      className="space-y-1"
                                      onBlur={(e) => {
                                        if (!e.currentTarget.contains(e.relatedTarget)) setEditing(null);
                                      }}
                                    >
                                      <select
                                        autoFocus
                                        value={entry.teacherId}
                                        onChange={(e) => pickMainTeacher(entry, e.target.value)}
                                        className={inputCls}
                                      >
                                        <option value="">TBA / not listed</option>
                                        {teachers.map((t) => (
                                          <option key={t.id} value={t.id}>
                                            {t.name}
                                          </option>
                                        ))}
                                      </select>
                                      <CoTeacherPicker
                                        coTeachers={entry.coTeachers ?? []}
                                        mainTeacherId={entry.teacherId}
                                        teachers={teachers}
                                        onChange={(coTeachers) =>
                                          updateEntry(entry.tempId, chooseTeachers(entry, { coTeachers }))
                                        }
                                      />
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setEditing({ tempId: entry.tempId, field: "teacher" })}
                                      // A test needs nobody to teach it.
                                      className={`${cellBtn} ${
                                        entry.teacherId
                                          ? ""
                                          : fromSheet && entry.type === "exam" && !teachersLabel(entry)
                                            ? "text-slate-400"
                                            : "text-amber-700"
                                      }`}
                                      title={teachersLabel(entry) || undefined}
                                    >
                                      {teachersLabel(entry) || (fromSheet && entry.type === "exam" ? "—" : "TBA")}
                                    </button>
                                  )}
                                </td>

                                {/* Room */}
                                <td className="px-2 py-1 align-middle">
                                  {isEditing("room") ? (
                                    <select
                                      autoFocus
                                      value={entry.roomNumber ?? (entry.roomText ? "unlisted" : "")}
                                      onChange={(e) => pickRoom(entry, e.target.value ? Number(e.target.value) : null)}
                                      onBlur={() => setEditing(null)}
                                      className={inputCls}
                                    >
                                      {entry.roomNumber === null && entry.roomText && (
                                        <option value="unlisted" disabled>
                                          {missingRoomLabel(entry)}
                                        </option>
                                      )}
                                      <option value="">No room</option>
                                      {roomChoices.map((room) => (
                                        <option key={room.number} value={room.number}>
                                          {room.name}
                                        </option>
                                      ))}
                                    </select>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setEditing({ tempId: entry.tempId, field: "room" })}
                                      className={`${cellBtn} ${entry.roomNumber === null ? "text-amber-700" : ""}`}
                                      title={entry.roomNumber === null ? missingRoomLabel(entry) : undefined}
                                    >
                                      {entry.roomNumber === null
                                        ? missingRoomLabel(entry)
                                        : roomName(scheduleRooms, entry.roomNumber)}
                                    </button>
                                  )}
                                </td>

                                {/* Subject, and whether it is a test */}
                                <td className="px-2 py-1 align-middle">
                                  {isEditing("subject") ? (
                                    <div
                                      className="space-y-1"
                                      onBlur={(e) => {
                                        if (!e.currentTarget.contains(e.relatedTarget)) setEditing(null);
                                      }}
                                    >
                                      <input
                                        autoFocus
                                        type="text"
                                        value={entry.subject}
                                        // Typed text is no longer the subject the sheet named.
                                        onChange={(e) =>
                                          updateEntry(entry.tempId, { subject: e.target.value, subjectId: undefined })
                                        }
                                        className={inputCls}
                                        aria-label="Subject"
                                      />
                                      <label className="flex items-center gap-1 text-[11px] text-slate-600">
                                        <input
                                          type="checkbox"
                                          checked={entry.type === "exam"}
                                          onChange={(e) =>
                                            updateEntry(entry.tempId, { type: e.target.checked ? "exam" : "class" })
                                          }
                                        />
                                        This is a test
                                      </label>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setEditing({ tempId: entry.tempId, field: "subject" })}
                                      className={cellBtn}
                                      title={entry.subject || undefined}
                                    >
                                      {entry.type === "exam" && (
                                        <span className="mr-1 rounded bg-violet-100 px-1 py-px text-[9px] font-bold uppercase text-violet-700">
                                          Test
                                        </span>
                                      )}
                                      {entry.subject || "—"}
                                    </button>
                                  )}
                                </td>

                                {/* Note */}
                                <td className="px-2 py-1 align-middle">
                                  {isEditing("note") ? (
                                    <input
                                      autoFocus
                                      type="text"
                                      value={entry.note || ""}
                                      onChange={(e) => updateEntry(entry.tempId, { note: e.target.value })}
                                      onBlur={() => setEditing(null)}
                                      className={inputCls}
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setEditing({ tempId: entry.tempId, field: "note" })}
                                      className={`${cellBtn} text-slate-500`}
                                      title={entry.note || undefined}
                                    >
                                      {entry.note || "—"}
                                    </button>
                                  )}
                                </td>

                                {/* Status */}
                                <td className="px-2 py-1 align-middle">
                                  <StatusBadge entry={entry} />
                                  {combinedWith(entry) && (
                                    <span
                                      title={combinedWith(entry)}
                                      className="ml-1 inline-flex items-center rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[11px] font-medium text-sky-700 cursor-help"
                                    >
                                      Combined
                                    </span>
                                  )}
                                </td>

                                {/* Delete */}
                                <td className="px-1 py-1 align-middle text-right">
                                  <button
                                    type="button"
                                    onClick={() => removeEntry(entry.tempId)}
                                    className="p-1 rounded text-slate-300 hover:text-red-600 hover:bg-red-50"
                                    title="Remove this entry"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                              {hasFixes && (
                                <tr className={`border-b border-slate-100 ${tint}`}>
                                  <td colSpan={columnCount} className="pb-1.5 pl-4 pr-3">
                                    <SheetRowFixes
                                      row={entry}
                                      issues={rowIssues}
                                      teachers={teachers}
                                      rooms={roomChoices}
                                      onTeacher={(printed, teacher) => pickUnknownTeacher(entry, printed, teacher)}
                                      onRoom={(roomNumber) => pickRoom(entry, roomNumber)}
                                      onUnread={(as) => updateEntry(entry.tempId, settleUnreadText(entry, as))}
                                    />
                                  </td>
                                </tr>
                              )}
                              </Fragment>
                            );
                          })}
                        {!isCollapsed && !fromSheet && groupControls(group.rows)}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <div className="shrink-0 border-t border-slate-200 px-3 py-1.5">
            <button
              type="button"
              onClick={() => onEntriesChange((current) => [...current, newBlankEntry(classLevels[0] || "")])}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-dashed border-emerald-300 text-emerald-700 text-[12px] font-medium hover:bg-emerald-50"
            >
              <Plus className="w-3.5 h-3.5" />
              Add row
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
