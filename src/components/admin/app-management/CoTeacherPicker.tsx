"use client";
/**
 * The other teachers of a class that has more than one: each removable, and a
 * list to add another from. The main teacher is never offered.
 */
import { coTeachersWithout, type CoTeacher } from "@/lib/schedule/teachers";

interface CoTeacherPickerProps {
  coTeachers: CoTeacher[];
  /** The class's main teacher. */
  mainTeacherId: string;
  teachers: { id: string; name: string }[];
  /** Teachers who cannot be added, with the reason shown beside the name. */
  unavailable?: (teacherId: string) => string | undefined;
  onChange: (coTeachers: CoTeacher[]) => void;
}

export default function CoTeacherPicker({
  coTeachers,
  mainTeacherId,
  teachers,
  unavailable,
  onChange,
}: CoTeacherPickerProps) {
  const shown = coTeachersWithout(coTeachers, mainTeacherId);
  const taken = new Set([mainTeacherId, ...shown.map((t) => t.teacherId ?? "")]);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {shown.map((teacher, index) => (
        <span
          key={teacher.teacherId || teacher.teacherName}
          className={`inline-flex items-center gap-1 rounded-full border pl-2.5 pr-1 py-0.5 text-xs ${
            teacher.teacherId
              ? "border-slate-200 bg-slate-50 text-slate-700"
              : "border-amber-200 bg-amber-50 text-amber-800"
          }`}
          title={teacher.teacherId ? undefined : "Not one of your teachers"}
        >
          {teacher.teacherName || "Teacher"}
          {!teacher.teacherId && " (not listed)"}
          <button
            type="button"
            onClick={() => onChange(shown.filter((_, i) => i !== index))}
            className="rounded-full px-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
            aria-label={`Remove ${teacher.teacherName || "this teacher"} from the class`}
            title="Remove"
          >
            ×
          </button>
        </span>
      ))}
      <select
        value=""
        onChange={(e) => {
          const added = teachers.find((t) => t.id === e.target.value);
          if (added) onChange([...shown, { teacherId: added.id, teacherName: added.name }]);
        }}
        aria-label="Add another teacher"
        className="max-w-full rounded border border-slate-200 bg-white px-1.5 py-1 text-xs text-slate-600"
      >
        <option value="">+ Add another teacher</option>
        {teachers
          .filter((t) => !taken.has(t.id))
          .map((t) => {
            const reason = unavailable?.(t.id);
            return (
              <option key={t.id} value={t.id} disabled={Boolean(reason)}>
                {t.name}
                {reason ? ` (${reason})` : ""}
              </option>
            );
          })}
      </select>
    </div>
  );
}
