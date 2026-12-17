"use client";
/**
 * Teacher Names — what the daily sheet calls each teacher and each subject.
 * Sits beside "Manage Rooms" on the Schedule page.
 *
 * The sheet says "Govind sir" and "Bio test". An import finds a teacher by a
 * short name saved here, then by full name, then by first name when only one
 * teacher has it. Two teachers who share a first name are told apart by the
 * short names on this screen.
 *
 * Every change is saved as it is made, so there is no Save button to forget.
 */
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import { Modal } from "@/components/ui/modal";
import { useTenant } from "@/lib/tenant/context";
import { permissionsDecision, permits } from "@/lib/tenant/access";
import { readAliases } from "@/lib/schedule/aliases";
import AliasEditor from "./AliasEditor";

interface TeacherNames {
  id: string;
  name: string;
  email?: string;
  aliases: string[];
  defaultSubjectId: string | null;
}

interface SubjectNames {
  id: string;
  name: string;
  aliases: string[];
}

type Tab = "teachers" | "subjects";

function readTeacher(row: Partial<TeacherNames>): TeacherNames {
  return {
    id: String(row.id ?? ""),
    name: row.name || "Teacher",
    email: row.email || undefined,
    aliases: readAliases(row.aliases),
    defaultSubjectId: row.defaultSubjectId ? String(row.defaultSubjectId) : null,
  };
}

export default function TeacherNamesConfig() {
  const tenant = useTenant();
  // Subject names need their own permission on the API; teachers' names need
  // the timetable editor's, which the page has already checked.
  const canEditSubjects = permits(permissionsDecision(tenant.context?.permissions, ["subjects.manage"]));

  const [isOpen, setIsOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("teachers");
  const [teachers, setTeachers] = useState<TeacherNames[]>([]);
  const [subjects, setSubjects] = useState<SubjectNames[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [subjectsError, setSubjectsError] = useState("");
  const [search, setSearch] = useState("");
  const [savingSubjectOf, setSavingSubjectOf] = useState("");

  const loadSubjects = useCallback(async () => {
    try {
      const data = (await apiFetch("/subjects")) as { subjects?: Partial<SubjectNames>[] } | null;
      setSubjects(
        (data?.subjects ?? []).map((s) => ({
          id: String(s.id ?? ""),
          name: s.name || "",
          aliases: readAliases(s.aliases),
        })),
      );
      setSubjectsError("");
    } catch (err) {
      setSubjectsError((err as Error).message || "Could not load the subjects.");
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const [rows] = await Promise.all([apiFetch("/schedule/teacher-profiles"), loadSubjects()]);
        if (!cancelled) setTeachers((Array.isArray(rows) ? rows : []).map(readTeacher));
      } catch (err) {
        if (!cancelled) setError((err as Error).message || "Could not load the teachers.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, loadSubjects]);

  const saveTeacher = async (id: string, change: { aliases?: string[]; defaultSubjectId?: string | null }) => {
    const saved = readTeacher(
      (await apiFetch(`/schedule/teacher-profiles/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify(change),
      })) as Partial<TeacherNames>,
    );
    setTeachers((prev) => prev.map((t) => (t.id === id ? saved : t)));
    // Choosing a built-in subject stores the subject list, which gives every
    // subject its own id. The ids on screen are then the old ones.
    if (saved.defaultSubjectId && !subjects.some((s) => s.id === saved.defaultSubjectId)) await loadSubjects();
  };

  const saveDefaultSubject = async (id: string, defaultSubjectId: string | null) => {
    setSavingSubjectOf(id);
    try {
      await saveTeacher(id, { defaultSubjectId });
    } catch (err) {
      toast.error((err as Error).message || "Could not save the default subject.");
    } finally {
      setSavingSubjectOf("");
    }
  };

  const saveSubject = async (id: string, aliases: string[]) => {
    const data = (await apiFetch(`/subjects/${encodeURIComponent(id)}/aliases`, {
      method: "PUT",
      body: JSON.stringify({ aliases }),
    })) as { subject?: Partial<SubjectNames> };
    const saved = data?.subject;
    if (!saved?.id || String(saved.id) !== id) return loadSubjects();
    setSubjects((prev) => prev.map((s) => (s.id === id ? { ...s, aliases: readAliases(saved.aliases) } : s)));
  };

  const wanted = search.trim().toLowerCase();
  const matches = (name: string, aliases: string[]) =>
    !wanted || name.toLowerCase().includes(wanted) || aliases.some((alias) => alias.includes(wanted));
  const shownTeachers = teachers.filter((t) => matches(t.name, t.aliases));
  const shownSubjects = subjects.filter((s) => matches(s.name, s.aliases));

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 px-4 py-2.5 rounded-lg text-sm font-semibold flex items-center gap-2 shadow-sm transition-all duration-200"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
        </svg>
        Teacher Names
      </button>

      <Modal
        open={isOpen}
        onOpenChange={setIsOpen}
        title="Teacher Names"
        description="The names the daily sheet uses for your teachers and subjects. An imported sheet uses them to find the right one. Changes are saved as you make them."
        wide
        footer={
          <button
            onClick={() => setIsOpen(false)}
            className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700"
          >
            Done
          </button>
        }
      >
        <div className="py-2 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden" role="tablist">
              {(["teachers", "subjects"] as Tab[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={`px-3 py-1.5 text-xs font-semibold capitalize ${
                    tab === key ? "bg-emerald-600 text-white" : "bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === "teachers" ? "Search teachers" : "Search subjects"}
              aria-label={tab === "teachers" ? "Search teachers" : "Search subjects"}
              className="w-48 rounded border border-slate-300 px-2 py-1.5 text-sm focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          {loading ? (
            <div className="py-12 flex justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600"></div>
            </div>
          ) : tab === "teachers" ? (
            <>
              <p className="text-xs text-slate-500 leading-relaxed">
                Leave out sir, ma&apos;am and miss: &ldquo;Govind sir&rdquo; is found by the name Govind. A first name is
                enough when only one teacher has it. If two teachers share one, give each a short name the sheet uses.
              </p>
              {error && (
                <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700 font-medium">{error}</div>
              )}
              <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
                {shownTeachers.map((teacher) => (
                  <div
                    key={teacher.id}
                    className="grid grid-cols-1 sm:grid-cols-[12rem_1fr_11rem] gap-2 sm:gap-3 items-start p-3 rounded-lg border border-slate-200 bg-white shadow-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800" title={teacher.name}>
                        {teacher.name}
                      </p>
                      {teacher.email && (
                        <p className="truncate text-[11px] text-slate-400" title={teacher.email}>
                          {teacher.email}
                        </p>
                      )}
                    </div>
                    <AliasEditor
                      aliases={teacher.aliases}
                      of={teacher.name}
                      onAdd={(alias) => saveTeacher(teacher.id, { aliases: [...teacher.aliases, alias] })}
                      onRemove={(alias) => saveTeacher(teacher.id, { aliases: teacher.aliases.filter((a) => a !== alias) })}
                    />
                    <label className="text-[11px] font-medium text-slate-500">
                      Default subject
                      <select
                        value={teacher.defaultSubjectId ?? ""}
                        disabled={savingSubjectOf === teacher.id}
                        onChange={(e) => saveDefaultSubject(teacher.id, e.target.value || null)}
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-normal text-slate-700 disabled:opacity-60"
                      >
                        <option value="">None</option>
                        {subjects.map((subject) => (
                          <option key={subject.id} value={subject.id}>
                            {subject.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                ))}
                {!error && shownTeachers.length === 0 && (
                  <p className="py-8 text-center text-sm text-slate-500">
                    {teachers.length ? "No teacher matches your search." : "No teachers yet."}
                  </p>
                )}
              </div>
            </>
          ) : (
            <>
              <p className="text-xs text-slate-500 leading-relaxed">
                What the sheet writes for a subject, like Bio for Biology or SS for Social Studies.
                {!canEditSubjects && " You can see this list but not change it."}
              </p>
              {subjectsError && (
                <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700 font-medium">{subjectsError}</div>
              )}
              <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
                {shownSubjects.map((subject) => (
                  <div
                    key={subject.id}
                    className="grid grid-cols-1 sm:grid-cols-[12rem_1fr] gap-2 sm:gap-3 items-start p-3 rounded-lg border border-slate-200 bg-white shadow-sm"
                  >
                    <p className="truncate text-sm font-semibold text-slate-800" title={subject.name}>
                      {subject.name}
                    </p>
                    <AliasEditor
                      aliases={subject.aliases}
                      of={subject.name}
                      disabled={!canEditSubjects}
                      onAdd={(alias) => saveSubject(subject.id, [...subject.aliases, alias])}
                      onRemove={(alias) => saveSubject(subject.id, subject.aliases.filter((a) => a !== alias))}
                    />
                  </div>
                ))}
                {!subjectsError && shownSubjects.length === 0 && (
                  <p className="py-8 text-center text-sm text-slate-500">
                    {subjects.length ? "No subject matches your search." : "No subjects yet."}
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </Modal>
    </>
  );
}
