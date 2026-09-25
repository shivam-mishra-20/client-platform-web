"use client";

/**
 * Bringing people in and helping them back in — without anyone ever seeing a
 * password.
 *
 *   Invite         creates the account with no usable password and returns a
 *                  one-time link for the person to set their own.
 *   Reset link     a one-time link for someone locked out.
 *   Sign out       ends every session of that account, on every device.
 *
 * The platform has no email service yet, so links are shown once for the
 * administrator to pass on; the screen says so rather than claiming a delivery.
 */

import React, { useState } from "react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import { absoluteLink, orgAdmin, type IssuedLink } from "@/lib/orgAdmin";
import { Field, Notice, OneTimeLink, Panel, PrimaryButton, QuietButton, errorText, inputClass } from "./ui";

interface Person {
  _id: string;
  name: string;
  email: string;
  role: string;
  status?: string;
  inviteTokenHash?: string;
}

export default function PeopleTab({ canInvite }: { canInvite: boolean }) {
  const [form, setForm] = useState({ name: "", email: "", role: "teacher" as "admin" | "teacher" | "student", empCode: "", classLevel: "", batch: "" });
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<(IssuedLink & { for: string }) | null>(null);
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<Person[] | null>(null);
  const [working, setWorking] = useState<string | null>(null);

  const invite = async () => {
    setBusy(true);
    try {
      const { user, invite } = await orgAdmin.invite({
        name: form.name.trim(),
        email: form.email.trim(),
        role: form.role,
        empCode: form.empCode.trim() || undefined,
        classLevel: form.role === "student" ? form.classLevel.trim() : undefined,
        batch: form.role === "student" ? form.batch.trim() : undefined,
      });
      setIssued({ ...invite, link: absoluteLink(invite.link), for: `${user.name} (${user.email})` });
      setForm({ ...form, name: "", email: "", empCode: "" });
      toast.success(`${user.name} was invited`);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const search = async () => {
    try {
      const list = (await apiFetch(`/users?search=${encodeURIComponent(query.trim())}`)) as Person[];
      setPeople(list.slice(0, 25));
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  const act = async (person: Person, action: "reset" | "reinvite" | "signout") => {
    if (action === "signout" && !confirm(`Sign ${person.name} out of every device?`)) return;
    setWorking(person._id + action);
    try {
      if (action === "signout") {
        await orgAdmin.signOut(person._id);
        toast.success(`${person.name} was signed out everywhere`);
      } else if (action === "reinvite") {
        const { invite } = await orgAdmin.reinvite(person._id);
        setIssued({ ...invite, link: absoluteLink(invite.link), for: `${person.name} (${person.email})` });
      } else {
        const { reset } = await orgAdmin.resetLink(person._id);
        setIssued({ ...reset, link: absoluteLink(reset.link), for: `${person.name} (${person.email})` });
      }
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setWorking(null);
    }
  };

  return (
    <div className="space-y-5">
      {issued ? (
        <div>
          <p className="mb-2 text-sm text-slate-600">
            Link for <span className="font-medium text-slate-900">{issued.for}</span>
          </p>
          <OneTimeLink link={issued.link} expiresAt={issued.expiresAt} onDone={() => setIssued(null)} />
        </div>
      ) : null}

      {canInvite ? (
        <Panel title="Invite someone" description="They choose their own password from the link. Nobody else ever knows it.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name">
              <input className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Email">
              <input className={inputClass} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            <Field label="Role" hint="Only a full administrator can invite another administrator.">
              <select className={inputClass} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as typeof form.role })}>
                <option value="teacher">Teacher</option>
                <option value="student">Student</option>
                <option value="admin">Administrator</option>
              </select>
            </Field>
            {form.role !== "admin" ? (
              <Field label={form.role === "teacher" ? "Employee code" : "Student code"}>
                <input className={inputClass} value={form.empCode} onChange={(e) => setForm({ ...form, empCode: e.target.value })} />
              </Field>
            ) : null}
            {form.role === "student" ? (
              <>
                <Field label="Class">
                  <input className={inputClass} placeholder="e.g. 11" value={form.classLevel} onChange={(e) => setForm({ ...form, classLevel: e.target.value })} />
                </Field>
                <Field label="Batch">
                  <input className={inputClass} value={form.batch} onChange={(e) => setForm({ ...form, batch: e.target.value })} />
                </Field>
              </>
            ) : null}
          </div>
          <div className="mt-4">
            <PrimaryButton busy={busy} disabled={!form.name.trim() || !form.email.trim()} onClick={invite}>
              Create invitation
            </PrimaryButton>
          </div>
        </Panel>
      ) : (
        <Notice>Your role cannot invite people.</Notice>
      )}

      <Panel title="Help someone back in" description="Find an account to send a reset link, resend an invitation, or sign it out everywhere.">
        <div className="flex gap-2">
          <input className={inputClass} placeholder="Name, email or code" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void search()} />
          <QuietButton onClick={() => void search()}>Search</QuietButton>
        </div>
        {people ? (
          people.length ? (
            <ul className="mt-4 divide-y divide-slate-100">
              {people.map((p) => (
                <li key={p._id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">{p.name}</p>
                    <p className="text-xs text-slate-500">
                      {p.email} · <span className="capitalize">{p.role}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <QuietButton disabled={working !== null} onClick={() => void act(p, "reset")}>Reset link</QuietButton>
                    <QuietButton disabled={working !== null} onClick={() => void act(p, "reinvite")}>Resend invite</QuietButton>
                    <QuietButton tone="danger" disabled={working !== null} onClick={() => void act(p, "signout")}>Sign out everywhere</QuietButton>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-slate-500">Nobody matched.</p>
          )
        ) : null}
      </Panel>
    </div>
  );
}
