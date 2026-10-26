"use client";

/**
 * Branding and the app's sign-in copy — the SAME organization record the
 * platform console edits and the mobile app is built from.
 *
 * Every field says where it shows up and when, from the server's own answer
 * (`effects`): the web panel and a signed-in app pick most changes up at once,
 * but an installed app's launch and sign-in screens were compiled into it, and
 * change only with the next build — which the platform runs, not this screen.
 *
 * Saving re-reads the session's branding, so this panel re-themes itself in
 * the new colours straight away.
 */

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { contrastRatio, normalizeHex, readableOn, shade } from "@platform/client-core";
import { orgAdmin, type BrandingView } from "@/lib/orgAdmin";
import { useTenant } from "@/lib/tenant/context";
import { inkOn } from "@/lib/tenant/branding";
import { monogramOf } from "@/lib/brand";
import { Effect, Field, Notice, Panel, QuietButton, SaveBar, SectionSkeleton, errorText, inputClass } from "./ui";

const TEXT: { key: string; label: string; max: number; hint?: string }[] = [
  { key: "appName", label: "App name", max: 40, hint: "The name under your app icon and in the browser tab." },
  { key: "tagline", label: "Tagline", max: 80 },
  { key: "documentHeader", label: "Header on exported papers", max: 120 },
  { key: "documentAddress", label: "Address on exported papers", max: 200 },
];
const COLORS: { key: string; label: string; hint: string }[] = [
  { key: "primaryColor", label: "Primary colour", hint: "Buttons, highlights and the selected menu item." },
  { key: "secondaryColor", label: "Secondary colour", hint: "Gradients and accents alongside the primary." },
  { key: "accentColor", label: "Accent colour", hint: "Headings and dark details in the app." },
  { key: "splashBackgroundColor", label: "Launch screen background", hint: "Behind your logo while the app opens." },
];
const IMAGES: { key: string; label: string; hint: string }[] = [
  { key: "logoUrl", label: "Logo", hint: "Square works best, at least 256×256." },
  { key: "splashImageUrl", label: "Launch image", hint: "Shown while the app opens." },
  { key: "faviconUrl", label: "Browser tab icon", hint: "Small square icon. Your logo is used if empty." },
];

export default function BrandingTab({ editable }: { editable: boolean }) {
  const tenant = useTenant();
  const [view, setView] = useState<BrandingView | null>(null);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);

  useEffect(() => {
    orgAdmin
      .branding()
      .then((v) => {
        setView(v);
        setSaved(JSON.stringify({ branding: v.branding, appExperience: v.appExperience }));
      })
      .catch((e) => setError(errorText(e)));
  }, []);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!view) return <SectionSkeleton rows={3} />;

  const dirty = JSON.stringify({ branding: view.branding, appExperience: view.appExperience }) !== saved;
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
      const next = await orgAdmin.saveBranding({ branding: view.branding, appExperience: view.appExperience });
      setView(next);
      setSaved(JSON.stringify({ branding: next.branding, appExperience: next.appExperience }));
      // Re-theme this panel (and every other open screen of the session) now.
      await tenant.refresh();
      toast.success("Branding saved");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const discard = () => {
    const back = JSON.parse(saved) as Pick<BrandingView, "branding" | "appExperience">;
    setView({ ...view, ...back });
  };

  return (
    <div className="space-y-5">
      <Notice tone="info" title="When changes show up">
        This panel and the student web portal update as soon as you save. An installed app&apos;s icon, launch screen
        and sign-in screen are built into it, so they change with the next app build, which the platform team runs.
        {view.lastAppBuild?.at
          ? ` Your app was last built on ${new Date(view.lastAppBuild.at).toLocaleDateString("en-IN")}.`
          : " Your app has not been built yet."}
      </Notice>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Panel title="Colours" description="Pick your institute's colours. Text in your colour is darkened automatically where it would be hard to read.">
            <div className="grid gap-5 sm:grid-cols-2">
              {COLORS.map((f) => (
                <Field key={f.key} label={f.label} hint={<>{f.hint}<Effect effect={view.effects[f.key]} /></>}>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label={`${f.label} picker`}
                      className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white p-1 disabled:cursor-not-allowed"
                      value={/^#[0-9a-f]{6}$/i.test(view.branding[f.key] ?? "") ? view.branding[f.key] : "#ffffff"}
                      disabled={!editable}
                      onChange={(e) => setBrand(f.key, e.target.value.toUpperCase())}
                    />
                    <input
                      className={`${inputClass} font-mono uppercase`}
                      placeholder="#RRGGBB"
                      value={view.branding[f.key] ?? ""}
                      disabled={!editable}
                      onChange={(e) => setBrand(f.key, e.target.value)}
                    />
                  </div>
                </Field>
              ))}
            </div>
          </Panel>

          <Panel title="Logo and images" description="PNG, JPEG, WebP or SVG. Upload, then save.">
            <div className="grid gap-5">
              {IMAGES.map((f) => (
                <Field key={f.key} label={f.label} hint={<>{f.hint}<Effect effect={view.effects[f.key]} /></>}>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                      {view.branding[f.key] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={view.branding[f.key]} alt="" className="h-full w-full object-contain" />
                      ) : (
                        <span className="text-[10px] text-slate-400">None</span>
                      )}
                    </span>
                    <input className={inputClass} placeholder="https://…" value={view.branding[f.key] ?? ""} disabled={!editable} onChange={(e) => setBrand(f.key, e.target.value)} />
                    {editable ? (
                      <label className="shrink-0">
                        <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={(e) => void upload(f.key, e.target.files?.[0])} />
                        <span className="inline-flex cursor-pointer items-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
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

          <Panel title="Names and printed papers">
            <div className="grid gap-4 sm:grid-cols-2">
              {TEXT.map((f) => (
                <Field key={f.key} label={f.label} hint={<>{f.hint}<Effect effect={view.effects[f.key]} /></>}>
                  <input className={inputClass} value={view.branding[f.key] ?? ""} maxLength={f.max} disabled={!editable} onChange={(e) => setBrand(f.key, e.target.value)} />
                </Field>
              ))}
            </div>
          </Panel>

          <Panel title="App sign-in screens" description="What people read on the installed app before they sign in.">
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
              <Field label="Short name" hint={<>Under the icon on small screens.<Effect effect={view.effects.shortName} /></>}>
                <input className={inputClass} maxLength={24} value={view.appExperience.shortName} disabled={!editable} onChange={(e) => setView({ ...view, appExperience: { ...view.appExperience, shortName: e.target.value } })} />
              </Field>
            </div>
          </Panel>
        </div>

        <div className="xl:sticky xl:top-6 xl:self-start">
          <BrandPreview branding={view.branding} name={view.branding.appName || tenant.organizationName || "Your institute"} />
          <p className="mt-3 text-xs leading-relaxed text-slate-500">
            Want different screen layouts in the app? Use{" "}
            <Link href="/dashboard/admin/app-management/design-studio" className="link-brand font-medium">
              Design Studio
            </Link>
            .
          </p>
        </div>
      </div>

      {!editable ? <Notice>Your role can view branding but not change it.</Notice> : null}
      {editable ? <SaveBar dirty={dirty} busy={busy} onSave={() => void save()} onDiscard={discard} label="Save branding" /> : null}
    </div>
  );
}

/** How the chosen colours look in this panel — before saving. */
function BrandPreview({ branding, name }: { branding: Record<string, string>; name: string }) {
  const p = useMemo(() => {
    const primary = normalizeHex(branding.primaryColor) ?? "#4F46E5";
    const secondary = normalizeHex(branding.secondaryColor) ?? "#0EA5E9";
    const soft = shade(primary, 0.88);
    const ink = inkOn(primary, soft);
    return { primary, secondary, soft, ink, on: readableOn(primary), raw: contrastRatio(primary, "#ffffff") };
  }, [branding.primaryColor, branding.secondaryColor]);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="h-1.5" style={{ background: `linear-gradient(135deg, ${p.primary}, ${p.secondary})` }} />
      <div className="p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Preview</p>
        <div className="mt-4 flex items-center gap-3">
          {branding.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={branding.logoUrl} alt="" className="h-11 w-11 rounded-xl border border-slate-200 bg-white object-cover" />
          ) : (
            <span className="flex h-11 w-11 items-center justify-center rounded-xl text-sm font-semibold" style={{ background: `linear-gradient(135deg, ${p.primary}, ${p.secondary})`, color: p.on }}>
              {monogramOf(name)}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">{name}</p>
            <p className="text-xs text-slate-500">App Management</p>
          </div>
        </div>
        <div className="mt-4 space-y-1">
          <div className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold" style={{ background: p.soft, color: p.ink }}>
            <span className="h-4 w-1 rounded-full" style={{ background: p.primary }} /> Selected menu item
          </div>
          <div className="px-3 py-2 text-sm text-slate-600">Another menu item</div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="rounded-lg px-4 py-2 text-sm font-semibold shadow-sm" style={{ background: p.primary, color: p.on }}>
            Primary button
          </span>
          <span className="text-sm font-medium" style={{ color: p.ink }}>
            A link
          </span>
        </div>
        {p.raw < 3 ? (
          <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            This primary colour is light, so text in it is shown darker ({p.ink}) to stay readable. Buttons use dark text on it.
          </p>
        ) : null}
      </div>
    </div>
  );
}
