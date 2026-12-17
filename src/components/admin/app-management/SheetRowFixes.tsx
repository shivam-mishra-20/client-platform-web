"use client";
/**
 * What stops one row of an Excel import from being saved, each with the choice
 * that settles it: who a name is, which room, what to do with unread text. A
 * clash or a wrong time is said in words and settled in the row itself.
 */
import { AlertTriangle } from "lucide-react";
import { unknownTeachers, type ReviewRow } from "@/lib/schedule/importReview";
import type { ScheduleRoom } from "@/lib/schedule/rooms";

/** Said by the controls below, or by the group's own Class/Batch line. */
const SAID_ELSEWHERE = new Set([
  "unknownTeacher",
  "unknownRoom",
  "unparsedText",
  "unknownBatch",
  "batchSelectionRequired",
  "classRequired",
]);

interface SheetRowFixesProps {
  row: ReviewRow;
  issues: { severity: string; rule?: string; message: string }[];
  teachers: { id: string; name: string }[];
  rooms: ScheduleRoom[];
  /** Null: nobody, take the name off the row. */
  onTeacher: (printed: string, teacher: { id: string; name: string } | null) => void;
  onRoom: (roomNumber: number | null) => void;
  onUnread: (as: "note" | "subject" | "nothing") => void;
}

const selectCls =
  "rounded border border-red-200 bg-white px-1.5 py-0.5 text-[12px] text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20";
const buttonCls =
  "rounded border border-slate-200 bg-white px-2 py-0.5 text-[12px] font-medium text-slate-700 hover:border-emerald-400 hover:text-emerald-700";

export function fixesNeeded(row: ReviewRow, issues: SheetRowFixesProps["issues"]): boolean {
  return (
    unknownTeachers(row).length > 0 ||
    (row.roomNumber === null && Boolean(row.roomText)) ||
    Boolean(row.unparsedText) ||
    messagesOf(issues).length > 0
  );
}

function messagesOf(issues: SheetRowFixesProps["issues"]): string[] {
  return Array.from(
    new Set(issues.filter((i) => i.severity === "error" && !SAID_ELSEWHERE.has(i.rule ?? "")).map((i) => i.message)),
  );
}

export default function SheetRowFixes({ row, issues, teachers, rooms, onTeacher, onRoom, onUnread }: SheetRowFixesProps) {
  return (
    <ul className="space-y-1 text-[12px] text-red-700">
      {unknownTeachers(row).map((printed) => (
        <Line key={`teacher ${printed}`}>
          <span>“{printed}” matches no teacher.</span>
          <select
            value=""
            aria-label={`Who is ${printed}?`}
            onChange={(e) => {
              if (e.target.value === "nobody") return onTeacher(printed, null);
              const teacher = teachers.find((t) => t.id === e.target.value);
              if (teacher) onTeacher(printed, teacher);
            }}
            className={selectCls}
          >
            <option value="">Choose who it is…</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
            <option value="nobody">Not a teacher: remove it</option>
          </select>
        </Line>
      ))}

      {row.roomNumber === null && row.roomText && (
        <Line>
          <span>“{row.roomText}” is not on the room list.</span>
          <select
            value=""
            aria-label={`Which room is ${row.roomText}?`}
            onChange={(e) => {
              if (e.target.value) onRoom(e.target.value === "none" ? null : Number(e.target.value));
            }}
            className={selectCls}
          >
            <option value="">Choose the room…</option>
            {rooms.map((room) => (
              <option key={room.number} value={room.number}>
                {room.name}
              </option>
            ))}
            <option value="none">No room</option>
          </select>
        </Line>
      )}

      {row.unparsedText && (
        <Line>
          <span>“{row.unparsedText}” could not be read.</span>
          <button type="button" className={buttonCls} onClick={() => onUnread("note")}>
            Keep as note
          </button>
          <button type="button" className={buttonCls} onClick={() => onUnread("subject")}>
            It is the subject
          </button>
          <button type="button" className={buttonCls} onClick={() => onUnread("nothing")}>
            Remove it
          </button>
        </Line>
      )}

      {messagesOf(issues).map((message) => (
        <Line key={message}>
          <span>{message}</span>
        </Line>
      ))}
    </ul>
  );
}

function Line({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-1.5">
      <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
      {children}
    </li>
  );
}
