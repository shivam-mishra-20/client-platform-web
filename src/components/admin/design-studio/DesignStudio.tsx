"use client";

/**
 * Design Studio — an institute's administrators choose how their mobile app
 * looks, and send that choice to the platform team for approval.
 *
 * ── Choosing is not changing ────────────────────────────────────────────────
 *   browse / customise   this page only; nothing is stored
 *   save draft           stored for the organization; nobody sees it
 *   submit               the platform team reviews it in the console
 *   approve → activate   platform staff, in the console
 *   build → store        platform staff build the app with it; students get
 *                        it with that app update
 *
 * The page offers only the actions the server says are available, and the
 * server re-checks each one against the same lifecycle rules this page reads
 * from @platform/client-core. What is stored is a template reference and four
 * overrides — never colours computed here, styles or code.
 *
 * ── One set of rules, everywhere ────────────────────────────────────────────
 * The catalogue, the resolver (contrast-safe colours), the audit and the
 * stage copy are the shared package's; the preview is the app's own screens
 * (DesignPreviewFrame). So the palette checked here is the palette the build
 * checks, and the preview is what students will see.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CATEGORIES,
  STAGE_COPY,
  TEMPLATES,
  contrastFailures,
  contrastPairings,
  normalizeOverrides,
  resolveDesign,
  searchTemplates,
  supportedModes,
  templateById,
  type CategoryId,
  type DesignOverrides,
  type DesignStage,
  type DesignTemplate,
  type ScreenId,
} from "@platform/client-core/dist/design";
import { normalizeHex } from "@platform/client-core";
import { orgAdmin } from "@/lib/orgAdmin";
import { appDesign, sameSelection, type DesignRequestView, type OrgDesignState } from "@/lib/appDesign";
import { Field, Notice, Panel, PrimaryButton, QuietButton, errorText, inputClass } from "@/components/admin/organization/ui";
import DesignPreviewFrame, { type PreviewMode, type PreviewState } from "./DesignPreviewFrame";
import TemplateSketch from "./TemplateSketch";

/* ── Static lists ────────────────────────────────────────────────────────── */

const SCREENS: { id: ScreenId; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "exams", label: "Exams" },
  { id: "waiting", label: "Instructions" },
  { id: "player", label: "Exam player" },
  { id: "results", label: "Results" },
  { id: "progress", label: "Progress" },
  { id: "timetable", label: "Timetable" },
  { id: "attendance", label: "Attendance" },
  { id: "resources", label: "Learn" },
  { id: "alerts", label: "Alerts" },
  { id: "profile", label: "Profile" },
  { id: "parent", label: "Parent home" },
];

const STATES: { id: PreviewState; label: string }[] = [
  { id: "content", label: "Content" },
  { id: "loading", label: "Loading" },
  { id: "empty", label: "Empty" },
  { id: "error", label: "Error" },
  { id: "offline", label: "Offline" },
];

const APPEARANCE_FILTERS = [
  { id: "all", label: "Any appearance" },
  { id: "light-only", label: "Light" },
  { id: "dark-only", label: "Dark" },
  { id: "adaptive", label: "Light & dark" },
] as const;
type AppearanceFilter = (typeof APPEARANCE_FILTERS)[number]["id"];

const STEPS: { stage: DesignStage; label: string; who: string }[] = [
  { stage: "draft", label: "Draft", who: "You" },
  { stage: "submitted", label: "Submitted", who: "Platform review" },
  { stage: "approved", label: "Approved", who: "Platform team" },
  { stage: "active", label: "Activated", who: "Platform team builds the app" },
];

const STAGE_TONE: Record<DesignStage, string> = {
  draft: "bg-slate-100 text-slate-700",
  submitted: "bg-sky-100 text-sky-800",
  "changes-requested": "bg-amber-100 text-amber-900",
  approved: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-700",
  active: "bg-emerald-600 text-white",
  superseded: "bg-slate-100 text-slate-500",
};

const categoryLabel = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)?.label ?? id;
const when = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "";

/** Overrides as the server will store them, without empty keys. */
function clean(overrides: DesignOverrides): DesignOverrides {
  return normalizeOverrides(overrides);
}

/* ══════════════════════════════════════════════════════════════════════════ */

export default function DesignStudio() {
  const [state, setState] = useState<OrgDesignState | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "save" | "submit" | "withdraw">(null);

  // The working selection. Starts from what is stored; edits stay local
  // until "Save draft".
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<DesignOverrides>({});
  const [brand, setBrand] = useState<{ primary?: string; accent?: string } | null>(null);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [s, caps] = await Promise.all([appDesign.state(), orgAdmin.capabilities()]);
      setState(s);
      setCanEdit(Boolean(caps.design ?? caps.branding));
      return s;
    } catch (e) {
      setLoadError(errorText(e));
      return null;
    }
  }, []);

  useEffect(() => {
    load().then((s) => {
      const start = s?.current?.selection ?? s?.active?.selection ?? null;
      if (start && templateById(start.templateId)) {
        setTemplateId(start.templateId);
        setOverrides(clean(start.overrides));
      }
    });
    // The institute's own brand colours, offered as a one-click starting point.
    orgAdmin
      .branding()
      .then((b) =>
        setBrand({
          primary: normalizeHex(b.branding?.primaryColor) ?? undefined,
          accent: normalizeHex(b.branding?.accentColor ?? b.branding?.secondaryColor) ?? undefined,
        }),
      )
      .catch(() => setBrand(null));
  }, [load]);

  const current = state?.current ?? null;
  const stage = current?.stage ?? null;
  const editableStage = !current || stage === "draft" || stage === "changes-requested";
  const editable = canEdit && editableStage;
  const working = templateId ? { templateId, overrides: clean(overrides) } : null;
  const saved = current ? { templateId: current.selection.templateId, overrides: clean(current.selection.overrides) } : null;
  const dirty = Boolean(working) && !sameSelection(working, saved);
  const activeSelection = state?.active
    ? { templateId: state.active.selection.templateId, overrides: clean(state.active.selection.overrides) }
    : null;
  // Sending the design the app already has, unchanged, would only queue a
  // review of nothing.
  const sameAsActive = !current && sameSelection(working, activeSelection);
  const canSubmit =
    canEdit && Boolean(working) && !sameAsActive && (stage === "draft" || stage === "changes-requested" || !current);
  const latestClosed = state?.history?.[0] ?? null;

  const run = async (kind: "save" | "submit" | "withdraw", fn: () => Promise<unknown>, done: string) => {
    setBusy(kind);
    setActionError(null);
    setMessage(null);
    try {
      await fn();
      await load();
      setMessage(done);
    } catch (e) {
      setActionError(errorText(e));
      await load();
    } finally {
      setBusy(null);
    }
  };

  const save = () =>
    working && run("save", () => appDesign.saveDraft(working), "Draft saved. Nobody sees it until it is submitted, approved and built.");

  const submit = () =>
    working &&
    run(
      "submit",
      async () => {
        // Submit exactly what is on screen: save first when it differs.
        if (dirty || !current || stage === "changes-requested") await appDesign.saveDraft(working);
        await appDesign.submit(note);
        setNote("");
      },
      "Submitted. The platform team will review it; you will see their decision here.",
    );

  const withdraw = () =>
    run("withdraw", () => appDesign.withdraw(), "Submission withdrawn. It is a draft again, and you can change it.");

  const template = templateId ? templateById(templateId) : null;

  return (
    <div className="space-y-6">
      {loadError ? <Notice tone="error">{loadError}</Notice> : null}
      {actionError ? <Notice tone="error">{actionError}</Notice> : null}
      {message ? <Notice tone="success">{message}</Notice> : null}

      <StatusPanel
        state={state}
        canEdit={canEdit}
        busy={busy}
        onWithdraw={withdraw}
        latestClosed={latestClosed}
      />

      {template ? (
        <Editor
          template={template}
          overrides={overrides}
          onOverrides={(next) => setOverrides(next)}
          editable={editable}
          brand={brand}
          lockedReason={
            !canEdit
              ? "You can browse and preview. Saving and submitting need the branding permission."
              : stage === "submitted"
                ? "This design is with the platform team. Withdraw it to make changes."
                : stage === "approved"
                  ? "Approved — the platform team will activate it and build your app. Changes now would need a new request after that."
                  : null
          }
          actions={
            canEdit && editableStage ? (
              <div className="space-y-3">
                <Field label="Note for the platform team (optional)" hint="Shown with your submission in the review queue.">
                  <textarea
                    className={`${inputClass} min-h-[72px]`}
                    maxLength={1000}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. Please match the new prospectus colours."
                  />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <QuietButton onClick={save} disabled={!working || !dirty || busy !== null}>
                    {busy === "save" ? "Saving…" : dirty || !current ? "Save draft" : "Draft saved"}
                  </QuietButton>
                  <PrimaryButton onClick={submit} disabled={!canSubmit} busy={busy === "submit"}>
                    Submit for approval
                  </PrimaryButton>
                </div>
                {sameAsActive ? (
                  <p className="text-xs text-slate-600">This is already your app&apos;s design. Change it, or pick another template, to submit.</p>
                ) : null}
                <p className="text-xs text-slate-500">
                  Submitting does not change your app. After approval the platform team activates the design and builds
                  a new version of your app with it; students get it when they install that update.
                </p>
              </div>
            ) : null
          }
        />
      ) : null}

      <Gallery
        selectedId={templateId}
        activeId={state?.active?.selection.templateId ?? null}
        draftId={current?.selection.templateId ?? null}
        onChoose={(id) => {
          setTemplateId(id);
          setMessage(null);
          if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />

      {state?.history?.length ? <HistoryPanel items={state.history} /> : null}
    </div>
  );
}

/* ── Where the request stands ────────────────────────────────────────────── */

function StatusPanel({
  state,
  canEdit,
  busy,
  onWithdraw,
  latestClosed,
}: {
  state: OrgDesignState | null;
  canEdit: boolean;
  busy: string | null;
  onWithdraw: () => void;
  latestClosed: DesignRequestView | null;
}) {
  if (!state) {
    return (
      <Panel title="Your app design" description="Loading…">
        <p className="text-sm text-slate-500">Loading the current design…</p>
      </Panel>
    );
  }
  const current = state.current;
  const active = state.active;
  const stage = current?.stage ?? null;
  const reached = (s: DesignStage) => {
    // Nothing in progress: the steps describe the design that is live, if any.
    if (!stage) return Boolean(active);
    const order: DesignStage[] = ["draft", "submitted", "approved", "active"];
    const at = order.indexOf(stage === "changes-requested" ? "draft" : stage);
    return order.indexOf(s) <= at;
  };
  const builds = active ? state.history.find((h) => h.id === active.requestId)?.builds ?? [] : [];
  const showRejected =
    !current && latestClosed && latestClosed.stage === "rejected" && (!active?.activatedAt || latestClosed.updatedAt > active.activatedAt);

  return (
    <Panel
      title="Your app design"
      description="What your institute's mobile app looks like, and where your latest choice stands."
      action={
        current?.actions.orgAdmin.includes("withdraw") && canEdit ? (
          <QuietButton onClick={onWithdraw} disabled={busy !== null}>
            {busy === "withdraw" ? "Withdrawing…" : "Withdraw submission"}
          </QuietButton>
        ) : null
      }
    >
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-slate-200 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">In your app builds now</p>
          {active ? (
            <>
              <p className="mt-1 text-base font-semibold text-slate-900">{active.template?.name ?? active.selection.templateId}</p>
              <p className="text-sm text-slate-500">
                Activated {when(active.activatedAt)}
                {builds.length ? ` · ${builds.length} build${builds.length === 1 ? "" : "s"} made with it` : " · not built yet"}
              </p>
              {active.compatibility === "major-changed" ? (
                <p className="mt-2 text-xs text-amber-800">
                  This template has had a major update since it was approved, so it may look different. Review it and
                  submit again if it no longer suits you.
                </p>
              ) : null}
            </>
          ) : (
            <p className="mt-1 text-sm text-slate-600">
              The platform&apos;s standard design. Choose a template below to give your app its own.
            </p>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Your latest choice</p>
          {current ? (
            <>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <p className="text-base font-semibold text-slate-900">{current.template?.name ?? current.selection.templateId}</p>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STAGE_TONE[current.stage]}`}>
                  {current.stageLabel}
                </span>
              </div>
              <p className="text-sm text-slate-500">{current.stageDetail}</p>
              {current.stage === "changes-requested" && current.decisionNote ? (
                <div className="mt-2">
                  <Notice tone="warn">
                    <span className="font-medium">The platform team asked for changes:</span> {current.decisionNote}
                  </Notice>
                </div>
              ) : null}
            </>
          ) : showRejected && latestClosed ? (
            <>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <p className="text-base font-semibold text-slate-900">{latestClosed.template?.name ?? latestClosed.selection.templateId}</p>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STAGE_TONE.rejected}`}>{STAGE_COPY.rejected.label}</span>
              </div>
              {latestClosed.decisionNote ? <p className="mt-1 text-sm text-slate-600">{latestClosed.decisionNote}</p> : null}
              <p className="text-sm text-slate-500">{STAGE_COPY.rejected.detail}</p>
            </>
          ) : (
            <p className="mt-1 text-sm text-slate-600">Nothing in progress. Pick a template below to start.</p>
          )}
        </div>
      </div>

      <ol className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Approval steps">
        {STEPS.map((s, i) => {
          const on = reached(s.stage);
          return (
            <li
              key={s.stage}
              className={`rounded-lg border px-3 py-2 text-sm ${on ? "border-emerald-300 bg-emerald-50" : "border-slate-200 bg-white"}`}
            >
              <span className={`font-medium ${on ? "text-emerald-800" : "text-slate-700"}`}>
                {i + 1}. {s.label}
              </span>
              <span className="block text-xs text-slate-500">{s.who}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-xs text-slate-500">
        After activation the platform team builds a new version of your app with this design and publishes it to the
        Play Store. Installed apps change only when students update.
      </p>
    </Panel>
  );
}

/* ── Preview + customise ─────────────────────────────────────────────────── */

function Editor({
  template,
  overrides,
  onOverrides,
  editable,
  brand,
  lockedReason,
  actions,
}: {
  template: DesignTemplate;
  overrides: DesignOverrides;
  onOverrides: (next: DesignOverrides) => void;
  editable: boolean;
  brand: { primary?: string; accent?: string } | null;
  lockedReason: string | null;
  actions: React.ReactNode;
}) {
  const [screen, setScreen] = useState<ScreenId>("home");
  const [mode, setMode] = useState<PreviewMode>(null);
  const [previewState, setPreviewState] = useState<PreviewState>("content");
  const modes = supportedModes(template);
  const cleanOverrides = useMemo(() => clean(overrides), [overrides]);
  const design = useMemo(
    () => resolveDesign(template, cleanOverrides, { mode: mode ?? undefined }),
    [template, cleanOverrides, mode],
  );
  const pairings = useMemo(() => contrastPairings(design), [design]);
  const failures = useMemo(() => contrastFailures(design), [design]);
  const seed = template.colors[design.mode] ?? template.colors.light ?? template.colors.dark;
  const moved = design.adjusted.filter((k) => k === "primary" || k === "accent");

  const set = (patch: Partial<DesignOverrides>) => {
    const next: DesignOverrides = { ...overrides, ...patch };
    (Object.keys(next) as (keyof DesignOverrides)[]).forEach((k) => next[k] === undefined && delete next[k]);
    onOverrides(next);
  };

  return (
    <Panel
      title={template.meta.name}
      description={`${categoryLabel(template.meta.category)} · ${template.meta.description}`}
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <div className="space-y-3">
          <DesignPreviewFrame
            templateId={template.meta.id}
            overrides={cleanOverrides}
            screen={screen}
            mode={mode}
            state={previewState}
            onScreen={setScreen}
            title={`${template.meta.name} preview`}
          />
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Screen">
            {SCREENS.map((s) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={screen === s.id}
                onClick={() => setScreen(s.id)}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                  screen === s.id ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <label className="flex items-center gap-1.5">
              Mode
              <select
                className="rounded border border-slate-200 px-1.5 py-1"
                value={mode ?? "auto"}
                onChange={(e) => setMode(e.target.value === "auto" ? null : (e.target.value as PreviewMode))}
              >
                <option value="auto">As configured</option>
                {modes.map((m) => (
                  <option key={m} value={m}>
                    {m === "light" ? "Light" : "Dark"}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5">
              State
              <select
                className="rounded border border-slate-200 px-1.5 py-1"
                value={previewState}
                onChange={(e) => setPreviewState(e.target.value as PreviewState)}
              >
                {STATES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <span>Sample content — your app shows your own students&apos; data.</span>
          </div>
        </div>

        <div className="space-y-5">
          {lockedReason ? <Notice tone="info">{lockedReason}</Notice> : null}

          <fieldset disabled={!editable} className="space-y-4 disabled:opacity-70">
            <ColorField
              label="Brand colour"
              value={overrides.primaryColor}
              fallback={seed?.primary ?? "#000000"}
              onChange={(hex) => set({ primaryColor: hex })}
            />
            <ColorField
              label="Accent colour"
              value={overrides.accentColor}
              fallback={seed?.accent ?? "#000000"}
              onChange={(hex) => set({ accentColor: hex })}
            />
            {brand && (brand.primary || brand.accent) ? (
              <QuietButton onClick={() => set({ primaryColor: brand.primary, accentColor: brand.accent })}>
                Use my institute&apos;s brand colours
              </QuietButton>
            ) : null}

            <Field label="Appearance" hint={template.appearance.note}>
              <div className="flex flex-wrap gap-1.5">
                {(["light", "dark", "system"] as const).map((v) => {
                  const supported = v === "system" || modes.includes(v);
                  const selected = (overrides.appearance ?? "system") === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      disabled={!supported}
                      onClick={() => set({ appearance: v === "system" ? undefined : v })}
                      className={`rounded-lg border px-3 py-1.5 text-sm ${
                        selected ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-700"
                      } disabled:opacity-40`}
                    >
                      {v === "light" ? "Light" : v === "dark" ? "Dark" : "Follow device"}
                    </button>
                  );
                })}
              </div>
            </Field>

            <Field label="Density">
              <div className="flex flex-wrap gap-1.5">
                {(["compact", "regular", "airy"] as const).map((v) => {
                  const selected = (overrides.density ?? template.spacing.density) === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => set({ density: v === template.spacing.density ? undefined : v })}
                      className={`rounded-lg border px-3 py-1.5 text-sm capitalize ${
                        selected ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-700"
                      }`}
                    >
                      {v}
                    </button>
                  );
                })}
              </div>
            </Field>

            <QuietButton onClick={() => onOverrides({})}>Reset to template defaults</QuietButton>
          </fieldset>

          <div className={`rounded-lg border p-4 ${failures.length ? "border-red-200 bg-red-50" : "border-emerald-200 bg-emerald-50"}`}>
            <p className={`text-sm font-medium ${failures.length ? "text-red-800" : "text-emerald-800"}`}>
              {failures.length ? `${failures.length} colour pairings need attention` : `All ${pairings.length} colour pairings pass`}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Text 4.5:1, controls and charts 3:1 (WCAG AA), checked in {design.mode} mode by the same audit the app
              build runs.
            </p>
            {moved.map((k) => {
              const before =
                normalizeHex(k === "primary" ? overrides.primaryColor : overrides.accentColor) ??
                (k === "primary" ? seed?.primary : seed?.accent) ??
                "#000000";
              const after = k === "primary" ? design.color.primary : design.color.accent;
              return (
                <p key={k} className="mt-2 flex items-center gap-2 text-xs text-slate-700">
                  <span className="inline-block h-4 w-4 rounded-full border border-black/10" style={{ background: before }} />→
                  <span className="inline-block h-4 w-4 rounded-full border border-black/10" style={{ background: after }} />
                  {k === "primary" ? "Brand" : "Accent"} fills adjusted {before.toUpperCase()} → {after.toUpperCase()} so
                  labels on them stay readable.
                </p>
              );
            })}
            {failures.slice(0, 3).map((f, i) => (
              <p key={i} className="mt-1 text-xs text-red-700">
                {f.label}: {f.ratio.toFixed(2)}:1 (needs {f.min}:1)
              </p>
            ))}
          </div>

          {actions}
        </div>
      </div>
    </Panel>
  );
}

function ColorField({
  label,
  value,
  fallback,
  onChange,
}: {
  label: string;
  value: string | undefined;
  fallback: string;
  onChange: (hex: string | undefined) => void;
}) {
  const [text, setText] = useState(value ?? "");
  useEffect(() => setText(value ?? ""), [value]);
  const shown = normalizeHex(value) ?? fallback;
  return (
    <Field label={label} hint={value ? undefined : "Using the template's own colour."}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} picker`}
          value={shown}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-12 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
        />
        <input
          className={`${inputClass} max-w-[140px] font-mono`}
          value={text}
          placeholder={fallback}
          onChange={(e) => {
            setText(e.target.value);
            const hex = normalizeHex(e.target.value);
            if (hex) onChange(hex);
            if (!e.target.value.trim()) onChange(undefined);
          }}
        />
        {value ? (
          <button type="button" className="text-xs text-slate-500 underline" onClick={() => onChange(undefined)}>
            Use template colour
          </button>
        ) : null}
      </div>
    </Field>
  );
}

/* ── The catalogue ───────────────────────────────────────────────────────── */

function Gallery({
  selectedId,
  activeId,
  draftId,
  onChoose,
}: {
  selectedId: string | null;
  activeId: string | null;
  draftId: string | null;
  onChoose: (id: string) => void;
}) {
  const [category, setCategory] = useState<CategoryId | "all">("all");
  const [appearance, setAppearance] = useState<AppearanceFilter>("all");
  const [query, setQuery] = useState("");
  const sketches = useMemo(() => new Map(TEMPLATES.map((t) => [t.meta.id, resolveDesign(t)])), []);

  const shown = useMemo(() => {
    const pool = TEMPLATES.filter(
      (t) =>
        (category === "all" || t.meta.category === category) &&
        (appearance === "all" || t.appearance.strategy === appearance),
    );
    return searchTemplates(query, pool, categoryLabel);
  }, [category, appearance, query]);

  return (
    <Panel
      title="Templates"
      description={`${TEMPLATES.length} designs, each with its own layouts, type, shapes and navigation. Every one is checked for legibility in every mode it supports.`}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <input
          type="search"
          className={`${inputClass} lg:max-w-xs`}
          placeholder="Search — e.g. serif, dark, calm"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search templates"
        />
        <div className="flex flex-wrap gap-1.5">
          {[{ id: "all" as const, label: "All" }, ...CATEGORIES].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                category === c.id ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <select
          className="rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-slate-700"
          value={appearance}
          onChange={(e) => setAppearance(e.target.value as AppearanceFilter)}
          aria-label="Appearance"
        >
          {APPEARANCE_FILTERS.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label}
            </option>
          ))}
        </select>
      </div>

      {shown.length === 0 ? (
        <p className="mt-6 text-sm text-slate-500">No templates match. Try fewer words or another category.</p>
      ) : (
        <ul className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((t) => {
            const d = sketches.get(t.meta.id)!;
            const selected = t.meta.id === selectedId;
            return (
              <li key={t.meta.id}>
                <button
                  type="button"
                  onClick={() => onChoose(t.meta.id)}
                  aria-pressed={selected}
                  className={`flex h-full w-full flex-col gap-3 rounded-xl border p-4 text-left transition-shadow hover:shadow-md ${
                    selected ? "border-emerald-500 ring-2 ring-emerald-200" : "border-slate-200"
                  }`}
                >
                  <div className="rounded-lg bg-slate-50 py-3">
                    <TemplateSketch design={d} />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-900">{t.meta.name}</span>
                    {t.meta.id === activeId ? (
                      <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-medium text-white">In your app</span>
                    ) : null}
                    {t.meta.id === draftId && t.meta.id !== activeId ? (
                      <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-medium text-sky-800">Your choice</span>
                    ) : null}
                  </div>
                  <p className="text-xs text-slate-500">{categoryLabel(t.meta.category)}</p>
                  <p className="text-sm text-slate-600">{t.meta.description}</p>
                  <div className="mt-auto flex items-center gap-1.5">
                    {[d.color.primary, d.color.accent, d.color.canvas, d.color.surface, d.color.inverse].map((hex, i) => (
                      <span key={i} className="h-4 w-4 rounded-full border border-black/10" style={{ background: hex }} />
                    ))}
                    <span className="ml-auto text-[11px] text-slate-500">
                      {t.appearance.strategy === "adaptive" ? "Light & dark" : t.appearance.strategy === "dark-only" ? "Dark" : "Light"}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/* ── Earlier requests ────────────────────────────────────────────────────── */

function HistoryPanel({ items }: { items: DesignRequestView[] }) {
  return (
    <Panel title="Earlier designs" description="Requests that were activated, replaced or not approved.">
      <ul className="divide-y divide-slate-100">
        {items.map((r) => (
          <li key={r.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-slate-900">{r.template?.name ?? r.selection.templateId}</p>
              {r.decisionNote ? <p className="text-xs text-slate-500">“{r.decisionNote}”</p> : null}
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className={`rounded-full px-2 py-0.5 font-medium ${STAGE_TONE[r.stage]}`}>{r.stageLabel}</span>
              {when(r.activatedAt ?? r.decidedAt ?? r.updatedAt)}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
