"use client";

/**
 * Who may create their own account in this institute's app — the same
 * registration settings the platform console edits, read and written through
 * the same server service. The app asks the server for these live, so a change
 * applies without a new build.
 */

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { orgAdmin, type RegistrationPolicy, type RegistrationRole, type RegistrationView } from "@/lib/orgAdmin";
import { Field, Notice, Panel, PrimaryButton, errorText, inputClass } from "./ui";

const POLICIES: { value: RegistrationPolicy; label: string; detail: string }[] = [
  { value: "invite", label: "By invitation only", detail: "No sign-up form. Your staff create or invite accounts." },
  { value: "approval", label: "Open, with approval", detail: "Anyone can apply; an administrator approves each student." },
  { value: "open", label: "Open", detail: "Students can sign in as soon as they register." },
];

const ROLES: { role: RegistrationRole; label: string; detail: string }[] = [
  { role: "student", label: "Students", detail: "Always offered while registration is open." },
  { role: "teacher", label: "Teachers", detail: "Always wait for an administrator, whatever the setting above." },
  {
    role: "parent",
    label: "Parents",
    detail: "Prove a child with the student code and the phone on the student's account; you confirm each link.",
  },
];

export default function RegistrationTab({ editable }: { editable: boolean }) {
  const [view, setView] = useState<RegistrationView | null>(null);
  const [roles, setRoles] = useState<Partial<Record<RegistrationRole, boolean>>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = (v: RegistrationView) => {
    setView(v);
    setRoles({ student: true, ...v.requestedRoles });
  };

  useEffect(() => {
    orgAdmin.registration().then(load).catch((e) => setError(errorText(e)));
  }, []);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!view) return <p className="text-sm text-slate-500">Loading…</p>;

  const save = async () => {
    setBusy(true);
    try {
      load(
        await orgAdmin.saveRegistration({
          policy: view.policy,
          roles: { ...roles, student: true },
          support: view.support,
          registerMessage: view.registerMessage,
        }),
      );
      toast.success("Registration settings saved");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {!view.deploymentOpen ? (
        <Notice tone="warn">
          The platform is not accepting public sign-ups at the moment, so the app shows your message and contact
          details instead of a form, whatever is chosen here.
        </Notice>
      ) : null}

      <Panel
        title="Public registration"
        description="Applies in the app straight away — no new build needed."
        action={editable ? <PrimaryButton busy={busy} onClick={save}>Save</PrimaryButton> : null}
      >
        <div className="grid gap-3 sm:grid-cols-3">
          {POLICIES.map((p) => (
            <button
              key={p.value}
              type="button"
              disabled={!editable}
              onClick={() => setView({ ...view, policy: p.value })}
              className={`text-left rounded-lg border px-4 py-3 transition-colors disabled:cursor-not-allowed ${
                view.policy === p.value ? "border-emerald-500 bg-emerald-50" : "border-slate-200 hover:bg-slate-50"
              }`}
            >
              <span className="block text-sm font-semibold text-slate-900">{p.label}</span>
              <span className="mt-1 block text-xs text-slate-500">{p.detail}</span>
            </button>
          ))}
        </div>
      </Panel>

      <Panel title="Who can register">
        <div className="divide-y divide-slate-100">
          {ROLES.map((r) => {
            const supported = view.supportedRoles.includes(r.role);
            const on = r.role === "student" ? true : Boolean(roles[r.role]);
            return (
              <div key={r.role} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">{r.label}</p>
                  <p className="text-xs text-slate-500">{supported ? r.detail : "Not available on this platform yet."}</p>
                </div>
                <input
                  type="checkbox"
                  aria-label={r.label}
                  className="h-5 w-5 accent-emerald-600"
                  checked={supported && on}
                  disabled={!editable || !supported || r.role === "student" || view.policy === "invite"}
                  onChange={(e) => setRoles({ ...roles, [r.role]: e.target.checked })}
                />
              </div>
            );
          })}
        </div>
        {roles.parent ? (
          <p className="mt-3 text-xs text-slate-500">
            Parent link requests wait for you under{" "}
            <Link href="/dashboard/admin/app-management/parent-requests" className="text-emerald-700 underline">
              Parent requests
            </Link>
            .
          </p>
        ) : null}
      </Panel>

      <Panel title="What people see" description="Shown on the register screen, and instead of it when registration is closed.">
        <div className="grid gap-4">
          <Field label="Message">
            <input className={inputClass} maxLength={140} value={view.registerMessage} disabled={!editable} onChange={(e) => setView({ ...view, registerMessage: e.target.value })} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Support email">
              <input className={inputClass} type="email" value={view.support.email} disabled={!editable} onChange={(e) => setView({ ...view, support: { ...view.support, email: e.target.value } })} />
            </Field>
            <Field label="Support phone" hint="The app's sign-in screen shows the version from its last build.">
              <input className={inputClass} value={view.support.phone} disabled={!editable} onChange={(e) => setView({ ...view, support: { ...view.support, phone: e.target.value } })} />
            </Field>
          </div>
        </div>
      </Panel>
      {!editable ? <Notice>Your role can view registration settings but not change them.</Notice> : null}
    </div>
  );
}
