"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { orgAdmin, type OrgProfile } from "@/lib/orgAdmin";
import { Field, Notice, Panel, SaveBar, SectionSkeleton, errorText, inputClass } from "./ui";

const CONTACT: { key: keyof OrgProfile["profile"]; label: string; type?: string; placeholder?: string }[] = [
  { key: "contactName", label: "Contact person", placeholder: "e.g. Priya Sharma" },
  { key: "contactEmail", label: "Contact email", type: "email", placeholder: "office@yourinstitute.in" },
  { key: "contactPhone", label: "Contact phone", type: "tel", placeholder: "+91 98765 43210" },
  { key: "website", label: "Website", type: "url", placeholder: "https://yourinstitute.in" },
];
const ADDRESS: { key: keyof OrgProfile["profile"]; label: string; wide?: boolean }[] = [
  { key: "address", label: "Street address", wide: true },
  { key: "city", label: "City" },
  { key: "state", label: "State" },
  { key: "country", label: "Country" },
];

export default function ProfileTab({ editable }: { editable: boolean }) {
  const [data, setData] = useState<OrgProfile | null>(null);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    orgAdmin
      .profile()
      .then((p) => {
        setData(p);
        setSaved(JSON.stringify(p));
      })
      .catch((e) => setError(errorText(e)));
  }, []);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <SectionSkeleton rows={3} />;

  const dirty = JSON.stringify(data) !== saved;
  const set = (patch: Partial<OrgProfile>) => setData({ ...data, ...patch });
  const setProfile = (key: string, value: string) => set({ profile: { ...data.profile, [key]: value } });

  const save = async () => {
    if (!data.name.trim()) {
      toast.error("The institute needs a name.");
      return;
    }
    setBusy(true);
    try {
      const next = await orgAdmin.saveProfile({ name: data.name, profile: data.profile, locale: data.locale });
      setData(next);
      setSaved(JSON.stringify(next));
      toast.success("Institute profile saved");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {!editable ? <Notice>Your role can view these details but not change them.</Notice> : null}

      <Panel title="Institute name" description="Shown in your app, on this panel, and on printed question papers.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Institute name">
            <input className={inputClass} value={data.name} maxLength={120} disabled={!editable} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Web address name" hint="Set when your institute was created. It can't be changed.">
            <input className={`${inputClass} font-mono`} value={data.slug} disabled />
          </Field>
        </div>
      </Panel>

      <Panel
        title="Contact"
        description="How the platform team reaches your institute. Students see the support email and phone under Sign-up & registration instead."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {CONTACT.map((f) => (
            <Field key={f.key} label={f.label}>
              <input
                className={inputClass}
                type={f.type ?? "text"}
                placeholder={f.placeholder}
                value={data.profile[f.key] ?? ""}
                disabled={!editable}
                onChange={(e) => setProfile(f.key, e.target.value)}
              />
            </Field>
          ))}
        </div>
      </Panel>

      <Panel title="Address">
        <div className="grid gap-4 sm:grid-cols-3">
          {ADDRESS.map((f) => (
            <div key={f.key} className={f.wide ? "sm:col-span-3" : undefined}>
              <Field label={f.label}>
                <input className={inputClass} value={data.profile[f.key] ?? ""} disabled={!editable} onChange={(e) => setProfile(f.key, e.target.value)} />
              </Field>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Region" description="How dates, times and amounts are shown across your institute's apps.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Time zone" hint="e.g. Asia/Kolkata">
            <input className={inputClass} value={data.locale.timezone ?? ""} disabled={!editable} onChange={(e) => set({ locale: { ...data.locale, timezone: e.target.value } })} />
          </Field>
          <Field label="Currency" hint="e.g. INR">
            <input className={inputClass} value={data.locale.currency ?? ""} disabled={!editable} onChange={(e) => set({ locale: { ...data.locale, currency: e.target.value } })} />
          </Field>
          <Field label="Language" hint="e.g. en">
            <input className={inputClass} value={data.locale.language ?? ""} disabled={!editable} onChange={(e) => set({ locale: { ...data.locale, language: e.target.value } })} />
          </Field>
        </div>
      </Panel>

      {editable ? (
        <SaveBar dirty={dirty} busy={busy} onSave={() => void save()} onDiscard={() => setData(JSON.parse(saved))} label="Save profile" />
      ) : null}
    </div>
  );
}
