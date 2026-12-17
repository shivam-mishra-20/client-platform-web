/**
 * What the import review screen changes in a row when the admin settles a
 * room or a teacher, and what it says about the row. Pure; drawn by
 * ScheduleImportReviewPanel.
 */
import { coTeachersWithout, type CoTeacher } from "./teachers";

/** The parts of an import row these rules read. */
export interface ReviewRow {
  roomNumber: number | null;
  /** The room as the sheet prints it, when it is none of the institute's ("P2"). */
  roomText?: string;
  teacherId: string;
  teacherName: string;
  coTeachers?: CoTeacher[];
  needsReview: boolean;
  uncertainFields: string[];
}

function withoutFlag(row: ReviewRow, field: string) {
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
