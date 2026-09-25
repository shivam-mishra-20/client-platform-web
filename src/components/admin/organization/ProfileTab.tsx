"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { orgAdmin, type OrgProfile } from "@/lib/orgAdmin";
import { Field, Notice, Panel, PrimaryButton, errorText, inputClass } from "./ui";

const CONTACT: { key: keyof OrgProfile["profile"]; label: string; type?: string }[] = [
  { key: "contactName", label: "Contact person" },
  { key: "contactEmail", label: "Contact email", type: "email" },
  { key: "contactPhone", label: "Contact phone", type: "tel" },
  { key: "website", label: "Website", type: "url" },
];
const ADDRESS: { key: keyof OrgProfile["profile"]; label: string }[] = [
  { key: "address", label: "Address" },
  { key: "city", label: "City" },
  { key: "state", label: "State" },
  { key: "country", label: "Country" },
];

export default function ProfileTab({ editable }: { editable: boolean }) {
  const [data, setData] = useState<OrgProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    orgAdmin.profile().then(setData).catch((e) => setError(errorText(e)));
  }, []);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <p className="text-sm text-slate-500">Loading…</p>;

  const set = (patch: Partial<OrgProfile>) => setData({ ...data, ...patch });
  const setProfile = (key: string, value: string) => set({ profile: { ...data.profile, [key]: value } });

  const save = async () => {
    setBusy(true);
    try {
      setData(await orgAdmin.saveProfile({ name: data.name, profile: data.profile, locale: data.locale }));
      toast.success("Institute profile saved");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <Panel
        title="Institute"
        description="How your institute is named across the platform. The web address name (slug) is fixed."
        action={editable ? <PrimaryButton busy={busy} onClick={save}>Save</PrimaryButton> : null}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Institute name">
            <input className={inputClass} value={data.name} maxLength={120} disabled={!editable} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Web address name" hint="Set when the institute was created.">
            <input className={`${inputClass} font-mono`} value={data.slug} disabled />
          </Field>
        </div>
      </Panel>

      <Panel title="Contact" description="Who the platform contacts about your institute. Students see the support details under Registration instead.">
        <div className="grid gap-4 sm:grid-cols-2">
          {CONTACT.map((f) => (
            <Field key={f.key} label={f.label}>
              <input
                className={inputClass}
                type={f.type ?? "text"}
                value={data.profile[f.key] ?? ""}
                disabled={!editable}
                onChange={(e) => setProfile(f.key, e.target.value)}
              />
            </Field>
          ))}
        </div>
      </Panel>

      <Panel title="Address">
        <div className="grid gap-4 sm:grid-cols-2">
          {ADDRESS.map((f) => (
            <Field key={f.key} label={f.label}>
              <input className={inputClass} value={data.profile[f.key] ?? ""} disabled={!editable} onChange={(e) => setProfile(f.key, e.target.value)} />
            </Field>
          ))}
        </div>
      </Panel>

      <Panel title="Region" description="Used for dates, times and currency across your institute's apps.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Time zone">
            <input className={inputClass} value={data.locale.timezone ?? ""} disabled={!editable} onChange={(e) => set({ locale: { ...data.locale, timezone: e.target.value } })} />
          </Field>
          <Field label="Currency">
            <input className={inputClass} value={data.locale.currency ?? ""} disabled={!editable} onChange={(e) => set({ locale: { ...data.locale, currency: e.target.value } })} />
          </Field>
          <Field label="Language">
            <input className={inputClass} value={data.locale.language ?? ""} disabled={!editable} onChange={(e) => set({ locale: { ...data.locale, language: e.target.value } })} />
          </Field>
        </div>
      </Panel>
      {!editable ? <Notice>Your role can view these details but not change them.</Notice> : null}
    </div>
  );
}
