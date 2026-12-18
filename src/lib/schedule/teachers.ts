/**
 * Who teaches a class. The daily sheet can name two people for one ("Kamal
 * sir/ Soniya ma'am"): the first is the class's teacher, the rest are its
 * `coTeachers`.
 */

export interface CoTeacher {
  /** Missing (or "") when the person has no account here. */
  teacherId?: string;
  teacherName?: string;
}

/** Everyone teaching the class, the main teacher first, each name once. */
export function teacherNames(row: { teacherName?: string; coTeachers?: CoTeacher[] | null }): string[] {
  const names = [row.teacherName, ...(row.coTeachers ?? []).map((t) => t?.teacherName)]
    .map((name) => (name ?? "").trim())
    .filter(Boolean);
  return Array.from(new Set(names));
}

/** "Kamal Joshi, Soniya Arora"; "" when nobody is set. */
export function teachersLabel(row: { teacherName?: string; coTeachers?: CoTeacher[] | null }): string {
  return teacherNames(row).join(", ");
}

/** A class's other teachers: each person once, and never the main teacher. */
export function coTeachersWithout(list: CoTeacher[] | null | undefined, mainId: string): CoTeacher[] {
  const seen = new Set<string>(mainId ? [mainId] : []);
  return (list ?? []).filter((teacher) => {
    const key = teacher?.teacherId || (teacher?.teacherName ?? "").trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
