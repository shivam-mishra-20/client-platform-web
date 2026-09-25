"use client";

/**
 * Branding and the app's sign-in copy — the SAME organization record the
 * platform console edits and the mobile app is built from.
 *
 * Every field says where it shows up and when, from the server's own answer
 * (`effects`): the web panel and a signed-in app pick most changes up at once,
 * but an installed app's launch and sign-in screens were compiled into it, and
 * change only with the next build — which the platform runs, not this screen.
 */

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { orgAdmin, type BrandingView } from "@/lib/orgAdmin";
import { Effect, Field, Notice, Panel, PrimaryButton, QuietButton, errorText, inputClass } from "./ui";

const TEXT: { key: string; label: string; max: number }[] = [
  { key: "appName", label: "App name", max: 40 },
  { key: "tagline", label: "Tagline", max: 80 },
  { key: "documentHeader", label: "Header on exported papers", max: 120 },
  { key: "documentAddress", label: "Address on exported papers", max: 200 },
];
const COLORS: { key: string; label: string }[] = [
  { key: "primaryColor", label: "Primary colour" },
  { key: "secondaryColor", label: "Secondary colour" },
  { key: "accentColor", label: "Accent colour" },
  { key: "splashBackgroundColor", label: "Launch screen background" },
];
const IMAGES: { key: string; label: string }[] = [
  { key: "logoUrl", label: "Logo" },
  { key: "splashImageUrl", label: "Launch image" },
  { key: "faviconUrl", label: "Browser tab icon" },
];

export default function BrandingTab({ editable }: { editable: boolean }) {
  const [view, setView] = useState<BrandingView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);

  useEffect(() => {
    orgAdmin.branding().then(setView).catch((e) => setError(errorText(e)));
  }, []);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!view) return <p className="text-sm text-slate-500">Loading…</p>;

  const setBrand = (key: string, value: string) => setView({ ...view, branding: { ...view.branding, [key]: value } });
  const setCopy = (key: keyof BrandingView["appExperience"]["authCopy"], value: string) =>
    setView({ ...view, appExperience: { ...view.appExperience, authCopy: { ...view.appExperience.authCopy, [key]: value } } });

  const upload = async (key: string, file: File | undefined) => {
    if (!file) return;
    setUploading(key);
    try {
      const { url } = await orgAdmin.uploadBrandAsset(file);
      setBrand(key, url);
      toast.success("Uploaded. Save to apply it.");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setUploading(null);
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      setView(await orgAdmin.saveBranding({ branding: view.branding, appExperience: view.appExperience }));
      toast.success("Branding saved");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const saveButton = editable ? <PrimaryButton busy={busy} onClick={save}>Save</PrimaryButton> : null;

  return (
    <div className="space-y-5">
      <Notice tone="warn">
        <p className="font-medium">What changes when</p>
        <p className="mt-1">
          The web panel and a signed-in app show your changes right away. An installed app&apos;s icon, launch screen
          and sign-in screen were built into it, so they change only with the next app build, which the platform
          team runs.
          {view.lastAppBuild?.at
            ? ` Your app was last built on ${new Date(view.lastAppBuild.at).toLocaleDateString("en-IN")}.`
            : " Your app has not been built yet."}
        </p>
      </Notice>

      <Panel title="Name and text" action={saveButton}>
        <div className="grid gap-4 sm:grid-cols-2">
          {TEXT.map((f) => (
            <Field key={f.key} label={f.label} hint={<Effect effect={view.effects[f.key]} />}>
              <input className={inputClass} value={view.branding[f.key] ?? ""} maxLength={f.max} disabled={!editable} onChange={(e) => setBrand(f.key, e.target.value)} />
            </Field>
          ))}
        </div>
      </Panel>

      <Panel title="Colours" description="Hex colours like #1E40AF.">
        <div className="grid gap-4 sm:grid-cols-2">
          {COLORS.map((f) => (
            <Field key={f.key} label={f.label} hint={<Effect effect={view.effects[f.key]} />}>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label={`${f.label} picker`}
                  className="h-9 w-10 rounded border border-slate-200 bg-white"
                  value={/^#[0-9a-f]{6}$/i.test(view.branding[f.key] ?? "") ? view.branding[f.key] : "#ffffff"}
                  disabled={!editable}
                  onChange={(e) => setBrand(f.key, e.target.value.toUpperCase())}
                />
                <input className={`${inputClass} font-mono`} placeholder="#RRGGBB" value={view.branding[f.key] ?? ""} disabled={!editable} onChange={(e) => setBrand(f.key, e.target.value)} />
              </div>
            </Field>
          ))}
        </div>
      </Panel>

      <Panel title="Images" description="PNG, JPEG, WebP or SVG. Upload, then save.">
        <div className="grid gap-4">
          {IMAGES.map((f) => (
            <Field key={f.key} label={f.label} hint={<Effect effect={view.effects[f.key]} />}>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                {view.branding[f.key] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={view.branding[f.key]} alt="" className="h-12 w-12 rounded-lg border border-slate-200 object-contain bg-slate-50" />
                ) : null}
                <input className={inputClass} placeholder="https://…" value={view.branding[f.key] ?? ""} disabled={!editable} onChange={(e) => setBrand(f.key, e.target.value)} />
                {editable ? (
                  <label className="shrink-0">
                    <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={(e) => void upload(f.key, e.target.files?.[0])} />
                    <span className="inline-flex cursor-pointer items-center rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                      {uploading === f.key ? "Uploading…" : "Upload"}
                    </span>
                  </label>
                ) : null}
                {editable && view.branding[f.key] ? <QuietButton onClick={() => setBrand(f.key, "")}>Remove</QuietButton> : null}
              </div>
            </Field>
          ))}
        </div>
      </Panel>

      <Panel title="App sign-in screens" description="Shown on the installed app before anyone signs in.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Welcome title" hint={<Effect effect={view.effects.welcomeTitle} />}>
            <input className={inputClass} maxLength={70} value={view.appExperience.authCopy.welcomeTitle} disabled={!editable} onChange={(e) => setCopy("welcomeTitle", e.target.value)} />
          </Field>
          <Field label="Welcome subtitle" hint={<Effect effect={view.effects.welcomeSubtitle} />}>
            <input className={inputClass} maxLength={140} value={view.appExperience.authCopy.welcomeSubtitle} disabled={!editable} onChange={(e) => setCopy("welcomeSubtitle", e.target.value)} />
          </Field>
          <Field label="Sign-in message" hint={<Effect effect={view.effects.loginMessage} />}>
            <input className={inputClass} maxLength={140} value={view.appExperience.authCopy.loginMessage} disabled={!editable} onChange={(e) => setCopy("loginMessage", e.target.value)} />
          </Field>
          <Field label="Short name" hint={<Effect effect={view.effects.shortName} />}>
            <input className={inputClass} maxLength={24} value={view.appExperience.shortName} disabled={!editable} onChange={(e) => setView({ ...view, appExperience: { ...view.appExperience, shortName: e.target.value } })} />
          </Field>
        </div>
      </Panel>
      {!editable ? <Notice>Your role can view branding but not change it.</Notice> : null}
    </div>
  );
}
