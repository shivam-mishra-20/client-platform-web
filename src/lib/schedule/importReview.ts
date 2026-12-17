/**
 * What the import review screen changes in a row when the admin settles a
 * room, a teacher, a class or text nobody could read, and what it says about
 * the row. Pure; drawn by ScheduleImportReviewPanel.
 */
import { normalizeLabel } from "./aliases";
import type { DefaultSubjects } from "./sheetImport";
import { coTeachersWithout, type CoTeacher } from "./teachers";

/** The parts of an import row these rules read. */
export interface ReviewRow {
  roomNumber: number | null;
  /** The room as the sheet prints it, when it is none of the institute's ("P2"). */
  roomText?: string;
  teacherId: string;
  teacherName: string;
  coTeachers?: CoTeacher[];
  subject?: string;
  subjectId?: string;
  note?: string;
  /** Text in the cell that the server could not place. */
  unparsedText?: string;
  needsReview: boolean;
  uncertainFields: string[];
}

function withoutFlag(row: Pick<ReviewRow, "uncertainFields">, field: string) {
  const uncertainFields = row.uncertainFields.filter((f) => f !== field);
  return { uncertainFields, needsReview: uncertainFields.length > 0 };
}

/** The admin has chosen a room, or "No room" (null). Either way it is settled. */
export function chooseRoom(row: ReviewRow, roomNumber: number | null) {
  return { roomNumber, roomText: undefined, ...withoutFlag(row, "roomNumber") };
}

/**
 * The admin has changed who teaches the class. The row stays flagged while it
 * still names someone who is not one of the institute's teachers.
 */
export function chooseTeachers(
  row: ReviewRow,
  change: { teacherId?: string; teacherName?: string; coTeachers?: CoTeacher[] },
) {
  const teacherId = change.teacherId ?? row.teacherId;
  const teacherName = change.teacherName ?? row.teacherName;
  const coTeachers = coTeachersWithout(change.coTeachers ?? row.coTeachers, teacherId);
  const known = Boolean(teacherId) && coTeachers.every((t) => Boolean(t.teacherId));
  return {
    teacherId,
    teacherName,
    coTeachers,
    ...(known ? withoutFlag(row, "teacherName") : {}),
  };
}

/** What the room cell says when the row has no room. */
export function missingRoomLabel(row: Pick<ReviewRow, "roomText">): string {
  return row.roomText ? `“${row.roomText}” not listed` : "No room";
}

const sameText = (a: string | undefined, b: string | undefined) =>
  normalizeLabel(a) !== "" && normalizeLabel(a) === normalizeLabel(b);

/** The people a row names who are none of the institute's teachers, as printed. */
export function unknownTeachers(row: Pick<ReviewRow, "teacherId" | "teacherName" | "coTeachers">): string[] {
  return [{ teacherId: row.teacherId, teacherName: row.teacherName }, ...(row.coTeachers ?? [])]
    .filter((t) => !t.teacherId && (t.teacherName ?? "").trim() !== "")
    .map((t) => (t.teacherName ?? "").trim());
}

/**
 * Say who a printed name is, main teacher or not. With null, nobody: the name
 * is taken off the row. The order on the sheet is kept.
 */
export function nameTeacher(row: ReviewRow, printed: string, teacher: { id: string; name: string } | null) {
  const everyone = [{ teacherId: row.teacherId, teacherName: row.teacherName }, ...(row.coTeachers ?? [])];
  const settled = everyone.flatMap((t): CoTeacher[] => {
    if (t.teacherId || !sameText(t.teacherName, printed)) return [t];
    return teacher ? [{ teacherId: teacher.id, teacherName: teacher.name }] : [];
  });
  const [main, ...coTeachers] = settled;
  return chooseTeachers(row, {
    teacherId: main?.teacherId ?? "",
    teacherName: main?.teacherName ?? "",
    coTeachers,
  });
}

/** A class with no subject written takes its teacher's, as when the sheet was read. */
export function withDefaultSubject<T extends ReviewRow>(row: T, defaults: DefaultSubjects | undefined): T {
  const usual = defaults?.[row.teacherId];
  if (!usual || (row.subject ?? "").trim()) return row;
  return { ...row, subject: usual.subject, subjectId: usual.subjectId };
}

/** Text that could not be read: kept as a note, taken as the subject, or removed. */
export function settleUnreadText(row: ReviewRow, as: "note" | "subject" | "nothing") {
  const text = (row.unparsedText ?? "").trim();
  return {
    unparsedText: undefined,
    ...(as === "note" ? { note: [row.note?.trim(), text].filter(Boolean).join(" ") } : {}),
    ...(as === "subject" ? { subject: text, subjectId: undefined } : {}),
  };
}

/**
 * The admin has said which class some rows are for. Their batch was another
 * class's, so it is asked again, from this class's batches.
 */
export function chooseClass(
  row: ReviewRow & { sourceCell?: string },
  classLevel: string,
  availableBatches: string[],
) {
  return {
    classLevel,
    batch: "",
    batches: [],
    availableBatches,
    batchSuggestions: [],
    batchStatus: row.sourceCell
      ? ("unknown-batch" as const)
      : availableBatches.length
        ? ("needs-selection" as const)
        : ("no-batches" as const),
    ...withoutFlag(row, "classLevel"),
  };
}
