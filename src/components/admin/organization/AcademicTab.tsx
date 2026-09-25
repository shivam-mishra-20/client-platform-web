"use client";

/**
 * Class levels, subjects, rooms and exam marking — the organization
 * configuration the console edits, through the same server service. Batches
 * keep their own screen (App management → Batches).
 */

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { orgAdmin, type ConfigurationView } from "@/lib/orgAdmin";
import { Field, Notice, Panel, PrimaryButton, QuietButton, errorText, inputClass } from "./ui";

type Level = { key: string; label: string };
type Room = { name: string; capacity: number };

function subjectNames(subjects: ConfigurationView["configuration"]["subjects"]): string[] {
  return (subjects as unknown[]).map((s) => (typeof s === "string" ? s : String((s as { name?: string })?.name ?? ""))).filter(Boolean);
}

export default function AcademicTab({ editable }: { editable: boolean }) {
  const [levels, setLevels] = useState<Level[]>([]);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [marking, setMarking] = useState({ correct: 1, incorrect: 0, unattempted: 0 });
  const [passPercentage, setPass] = useState<number | "">("");
  const [defaults, setDefaults] = useState<ConfigurationView["configuration"]["usingDefaults"] | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"config" | "policy" | null>(null);

  useEffect(() => {
    orgAdmin
      .configuration()
      .then(({ configuration, policy }) => {
        setLevels(configuration.classLevels.map((c) => ({ key: c.key, label: c.label })));
        setSubjects(subjectNames(configuration.subjects));
        setRooms(configuration.rooms.map((r) => ({ name: r.name, capacity: r.capacity })));
        setDefaults(configuration.usingDefaults);
        setMarking({ ...policy.exam.markingScheme });
        setPass(typeof policy.grading?.passPercentage === "number" ? policy.grading.passPercentage : "");
        setLoaded(true);
      })
      .catch((e) => setError(errorText(e)));
  }, []);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!loaded) return <p className="text-sm text-slate-500">Loading…</p>;

  const saveConfig = async () => {
    setBusy("config");
    try {
      const { applied } = await orgAdmin.saveConfiguration({
        classLevels: levels.filter((l) => l.label.trim()).map((l) => ({ key: (l.key || l.label).trim(), label: l.label.trim() })),
        subjects: subjects.filter((s) => s.trim()).map((name) => ({ name: name.trim() })),
        rooms: rooms.filter((r) => r.name.trim()),
      });
      setDefaults({ classLevels: false, subjects: false, rooms: false });
      toast.success(`Saved ${applied.classLevels ?? 0} classes, ${applied.subjects ?? 0} subjects, ${applied.rooms ?? 0} rooms`);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const savePolicy = async () => {
    setBusy("policy");
    try {
      await orgAdmin.savePolicy({
        exam: { markingScheme: marking },
        ...(passPercentage === "" ? {} : { grading: { passPercentage } }),
      });
      toast.success("Exam policy saved");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <Notice>
        Saving a list replaces it. Existing exams and students keep the values they already have; renaming a class
        here does not rename it on them.
      </Notice>

      <Panel
        title="Class levels"
        description={defaults?.classLevels ? "Using the platform defaults until you save your own." : undefined}
        action={editable ? <PrimaryButton busy={busy === "config"} onClick={saveConfig}>Save classes, subjects & rooms</PrimaryButton> : null}
      >
        <div className="space-y-2">
          {levels.map((l, i) => (
            <div key={i} className="flex gap-2">
              <input className={inputClass} placeholder="Label, e.g. Class 11" value={l.label} disabled={!editable} onChange={(e) => setLevels(levels.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              <input className={`${inputClass} max-w-[9rem] font-mono`} placeholder="Key, e.g. 11" value={l.key} disabled={!editable} onChange={(e) => setLevels(levels.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))} />
              {editable ? <QuietButton tone="danger" onClick={() => setLevels(levels.filter((_, j) => j !== i))}>Remove</QuietButton> : null}
            </div>
          ))}
          {editable ? <QuietButton onClick={() => setLevels([...levels, { key: "", label: "" }])}>Add class level</QuietButton> : null}
        </div>
      </Panel>

      <Panel title="Subjects" description={defaults?.subjects ? "Using the platform defaults until you save your own." : undefined}>
        <div className="flex flex-wrap gap-2">
          {subjects.map((s, i) => (
            <span key={i} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 pl-3 pr-1 py-1 text-sm">
              <input className="w-28 bg-transparent outline-none" value={s} disabled={!editable} onChange={(e) => setSubjects(subjects.map((x, j) => (j === i ? e.target.value : x)))} />
              {editable ? (
                <button type="button" aria-label={`Remove ${s}`} className="rounded-full px-2 text-slate-400 hover:text-red-600" onClick={() => setSubjects(subjects.filter((_, j) => j !== i))}>
                  ×
                </button>
              ) : null}
            </span>
          ))}
          {editable ? <QuietButton onClick={() => setSubjects([...subjects, ""])}>Add subject</QuietButton> : null}
        </div>
      </Panel>

      <Panel title="Rooms" description="Used for exam seating. Capacity is the number of seats.">
        <div className="space-y-2">
          {rooms.map((r, i) => (
            <div key={i} className="flex gap-2">
              <input className={inputClass} placeholder="Room name" value={r.name} disabled={!editable} onChange={(e) => setRooms(rooms.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <input className={`${inputClass} max-w-[7rem]`} type="number" min={0} value={r.capacity} disabled={!editable} onChange={(e) => setRooms(rooms.map((x, j) => (j === i ? { ...x, capacity: Number(e.target.value) || 0 } : x)))} />
              {editable ? <QuietButton tone="danger" onClick={() => setRooms(rooms.filter((_, j) => j !== i))}>Remove</QuietButton> : null}
            </div>
          ))}
          {editable ? <QuietButton onClick={() => setRooms([...rooms, { name: "", capacity: 30 }])}>Add room</QuietButton> : null}
        </div>
      </Panel>

      <Panel
        title="Exam marking"
        description="The default for new exams. An exam can still set its own."
        action={editable ? <PrimaryButton busy={busy === "policy"} onClick={savePolicy}>Save exam policy</PrimaryButton> : null}
      >
        <div className="grid gap-4 sm:grid-cols-4">
          {(["correct", "incorrect", "unattempted"] as const).map((k) => (
            <Field key={k} label={k === "correct" ? "Correct answer" : k === "incorrect" ? "Wrong answer" : "Not attempted"}>
              <input className={inputClass} type="number" step="0.25" value={marking[k]} disabled={!editable} onChange={(e) => setMarking({ ...marking, [k]: Number(e.target.value) })} />
            </Field>
          ))}
          <Field label="Pass percentage">
            <input className={inputClass} type="number" min={0} max={100} value={passPercentage} disabled={!editable} onChange={(e) => setPass(e.target.value === "" ? "" : Number(e.target.value))} />
          </Field>
        </div>
      </Panel>
    </div>
  );
}
