"use client";
/**
 * Importing a day: pick the Excel sheet (or a photo of it), settle what could
 * not be read, look at what publishing changes, publish.
 *
 * The rows live on the server as the date's draft from the moment they are
 * read, so another admin or another device can go on with them; this screen
 * saves every edit to it (lib/schedule/draftSaver.ts). Mounted while it is
 * open, on one draft at a time.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import { toast } from "sonner";
import {
  DocumentArrowUpIcon,
  TableCellsIcon,
  XMarkIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import { apiFetch, API_BASE, authFetch } from "@/lib/api";
import { DraftSaver, unsentEdits, type ServerDraft } from "@/lib/schedule/draftSaver";
import {
  allConfirmed,
  dayPath,
  draftLabel,
  isScheduleDate,
  publishedSentence,
  readDayStatus,
  refusalCode,
  type DayPreview,
  type DayPublished,
  type DayStatus,
} from "@/lib/schedule/scheduleDays";
import { dayLabel, importFile, sheetFound, type TabChoice } from "@/lib/schedule/sheetImport";
import DayChanges from "./DayChanges";
import DayConfirmations from "./DayConfirmations";
import SheetTabPicker from "./SheetTabPicker";
import ScheduleImportReviewPanel, {
  ScheduleImportEntry,
  ScheduleImportIssue,
} from "./ScheduleImportReviewPanel";

interface BatchOption {
  _id: string;
  name: string;
  classLevels: string[];
}

interface TeacherOption {
  id: string;
  name: string;
}

interface TimeSlotOption {
  start: string;
  end: string;
  label: string;
}

interface ScheduleImportFlowProps {
  /** The date to start from. */
  dateKey: string;
  /** Go on with that date's draft instead of reading a new file. */
  openDraft: boolean;
  /** Closed; `dateKey` is the date of the draft that was open, if one was. */
  onClose: (dateKey?: string) => void;
  onPublished: (dateKey: string) => void;
  batches: BatchOption[];
  teachers: TeacherOption[];
  visibleTimeSlots: TimeSlotOption[];
  classLevels: string[];
}

type Step = "loading" | "upload" | "review" | "publish" | "done";
type Draft = ServerDraft<ScheduleImportEntry>;

// The background extraction job being waited on, so a refresh resumes it.
const JOB_KEY = "scheduleImport_job";
const JOB_POLL_MS = 2500;
const SAVE_AFTER_MS = 600;

/** What the admin is told while a background extraction job runs. */
function stageLabel(jobState?: string, stage?: string): string {
  if (jobState === "deferred") return "Waiting for free AI capacity — this continues automatically…";
  if (jobState === "queued") return stage === "retrying" ? "Retrying…" : "Queued…";
  return "Reading schedule… this can take up to a minute";
}

const messageOf = (error: unknown, fallback: string) => (error as Error)?.message || fallback;

export default function ScheduleImportFlow({
  dateKey,
  openDraft,
  onClose,
  onPublished,
  batches,
  teachers,
  visibleTimeSlots,
  classLevels,
}: ScheduleImportFlowProps) {
  const [step, setStep] = useState<Step>(openDraft ? "loading" : "upload");

  // Upload step
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [selectedKind, setSelectedKind] = useState<"photo" | "excel">("photo");
  // Set when the workbook's date does not say which tab to read.
  const [tabChoice, setTabChoice] = useState<TabChoice | null>(null);
  const [dateHint, setDateHint] = useState(dateKey);
  // What there already is for the chosen date: reading a file replaces its draft.
  const [hintDay, setHintDay] = useState<DayStatus | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractStage, setExtractStage] = useState<string | null>(null);
  const [extractError, setExtractError] = useState<string | null>(null);
  const polling = useRef({ stopped: false });
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Review step. `draft` is the one that was opened; the rows and the date on
  // screen are `entries` and `scheduleDate`, saved to it by `saver`.
  const [draft, setDraft] = useState<Draft | null>(null);
  const saver = useRef<DraftSaver<ScheduleImportEntry, ScheduleImportIssue> | null>(null);
  const [scheduleDate, setScheduleDate] = useState(dateKey);
  const [entries, setEntries] = useState<ScheduleImportEntry[]>([]);
  const [issues, setIssues] = useState<ScheduleImportIssue[]>([]);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "failed">("saved");
  // Somebody else changed, published or discarded this draft.
  const [overtaken, setOvertaken] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // Set when the server judged the reading too thin to trust. Publishing is
  // withheld until the admin explicitly confirms they have checked it.
  const [incompleteAcknowledged, setIncompleteAcknowledged] = useState(false);
  const sheet = draft?.review.sheet ?? null;
  // The backend reports which transcribed cells it refused to turn into
  // entries. Not rendering it meant a partial extraction looked identical to a
  // complete one, which is why "only some rows came through" went unnoticed.
  const found = draft?.review ?? null;
  const warnings = found?.warnings ?? [];

  // Publish step
  const [preview, setPreview] = useState<DayPreview<ScheduleImportIssue> | null>(null);
  // The preview's questions the admin has ticked (a past date, batches of two classes together).
  const [confirmed, setConfirmed] = useState<string[]>([]);
  const [busy, setBusy] = useState<"comparing" | "publishing" | "closing" | null>(null);

  // Done step
  const [published, setPublished] = useState<DayPublished | null>(null);

  /** Start reviewing a draft, as the server has it. */
  const openReview = useCallback((opened: Draft, openIssues: ScheduleImportIssue[]) => {
    const unsent = unsentEdits<ScheduleImportEntry>(opened, localStorage);
    if (unsent === "stale") {
      toast.warning("This draft was changed somewhere else since. Edits that were not saved here are left out.");
    }
    saver.current = new DraftSaver(opened, apiFetch, localStorage);
    setDraft(opened);
    setScheduleDate(opened.dateKey);
    setEntries(unsent && unsent !== "stale" ? unsent.rows : opened.rows);
    setIssues(openIssues);
    setSaveState("saved");
    setOvertaken(false);
    setProblem(null);
    setIncompleteAcknowledged(false);
    setPreview(null);
    setStep("review");
  }, []);

  const loadDraft = useCallback(
    async (date: string, isCurrent: () => boolean = () => true) => {
      setStep("loading");
      setExtractError(null);
      try {
        const day = (await apiFetch(dayPath(date))) as DayStatus & {
          draft: (Omit<Draft, "dateKey"> & { issues?: ScheduleImportIssue[] }) | null;
        };
        if (!isCurrent()) return;
        if (!day.draft) {
          setDateHint(date);
          setExtractError(`There is no draft for ${dayLabel(date)} any more: it was published or discarded.`);
          setStep("upload");
          return;
        }
        const { updatedAt, rows, source, review, issues: open } = day.draft;
        openReview({ dateKey: date, updatedAt, rows, source, review: review ?? {} }, open ?? []);
      } catch (err) {
        if (!isCurrent()) return;
        setDateHint(date);
        setExtractError(messageOf(err, "Could not open the draft."));
        setStep("upload");
      }
    },
    [openReview]
  );

  useEffect(() => {
    if (!openDraft) return;
    let current = true;
    loadDraft(dateKey, () => current);
    return () => {
      current = false;
    };
    // Once: the parent mounts this for one date.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (step !== "upload" || !isScheduleDate(dateHint)) return;
    let current = true;
    setHintDay(null);
    readDayStatus(dateHint, apiFetch)
      .then((day) => current && setHintDay(day))
      // Only a courtesy: the import itself says what is wrong.
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [step, dateHint]);

  useEffect(() => {
    return () => {
      if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    };
  }, [filePreviewUrl]);

  /** Save what is on screen now. False when it could not be. */
  const saveNow = useCallback(async (): Promise<boolean> => {
    const current = saver.current;
    if (!current) return true;
    const edit = { dateKey: scheduleDate, rows: entries };
    if (current.isSaved(edit)) return true;
    setSaveState("saving");
    setProblem(null);
    try {
      const open = await current.save(edit);
      if (open) setIssues(open);
      setSaveState("saved");
      return true;
    } catch (err) {
      const refused = refusalCode(err) === "DRAFT_CHANGED";
      if (refused && scheduleDate !== current.dateKey) {
        // The draft stays where it was: the other date has one of its own.
        toast.error(`${dayLabel(scheduleDate)} already has a draft. Publish or discard that one first.`);
        setScheduleDate(current.dateKey);
        setSaveState("saved");
        return false;
      }
      setOvertaken(refused);
      setSaveState("failed");
      setProblem(messageOf(err, "Could not save the draft."));
      return false;
    }
  }, [entries, scheduleDate]);

  // Every edit is kept in the browser at once and saved shortly after.
  useEffect(() => {
    const edit = { dateKey: scheduleDate, rows: entries };
    if (step !== "review" || overtaken || !saver.current || saver.current.isSaved(edit)) return;
    saver.current.keep(edit);
    const timer = setTimeout(saveNow, SAVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [step, overtaken, entries, scheduleDate, saveNow]);

  const handleFileSelect = useCallback((file: File) => {
    const picked = importFile(file);
    if (picked.kind === undefined) {
      setExtractError(picked.error);
      return;
    }
    setExtractError(null);
    setTabChoice(null);
    setSelectedFile(file);
    setSelectedKind(picked.kind);
    setFilePreviewUrl(picked.kind === "photo" ? URL.createObjectURL(file) : null);
  }, []);

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") setDragActive(true);
    else if (e.type === "dragleave") setDragActive(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);
      if (e.dataTransfer.files?.[0]) handleFileSelect(e.dataTransfer.files[0]);
    },
    [handleFileSelect]
  );

  /** What was read from a photo becomes the draft of the date on it. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function applyExtraction(data: any) {
    const { dateKey: date, ...body }: Omit<Draft, "updatedAt"> = {
      dateKey: data.scheduleDate,
      rows: data.entries || [],
      source: { type: "photo", fileName: selectedFile?.name },
      review: {
        imageUrl: data.imageUrl,
        warnings: Array.isArray(data.warnings) ? data.warnings : [],
        summary: data.summary ?? null,
        rejectedCount: data.meta?.rejectedCount ?? 0,
        incomplete: Boolean(data.incomplete),
      },
    };
    const saved = (await apiFetch(dayPath(date, "/draft"), {
      method: "PUT",
      body: JSON.stringify({ ...body, replace: true }),
    })) as { updatedAt: string; issues?: ScheduleImportIssue[] };
    openReview({ dateKey: date, ...body, updatedAt: saved.updatedAt }, saved.issues ?? []);
  }

  // Wait for a background extraction job. The job runs on the server whether
  // or not this page stays open; its id is kept so a refresh picks it up.
  async function pollJob(jobId: string) {
    const run = { stopped: false };
    polling.current = run;
    for (;;) {
      if (run.stopped) return;
      const res = await authFetch(`${API_BASE}/schedule/extract-jobs/${encodeURIComponent(jobId)}`);
      const job = await res.json().catch(() => null);
      if (run.stopped) return;
      if (res.status === 404) {
        sessionStorage.removeItem(JOB_KEY);
        throw new Error("This extraction is no longer available. Please upload the photo again.");
      }
      if (!res.ok) throw new Error(job?.error || "Couldn't check the extraction.");
      if (job.jobState === "completed") {
        await applyExtraction(job.result || {});
        // Only now: until the rows are saved, the job is the only place they are.
        sessionStorage.removeItem(JOB_KEY);
        return;
      }
      if (job.jobState === "failed" || job.jobState === "cancelled") {
        sessionStorage.removeItem(JOB_KEY);
        throw new Error(job.error?.message || "Couldn't read this schedule image.");
      }
      setExtractStage(stageLabel(job.jobState, job.stage));
      await new Promise((r) => setTimeout(r, JOB_POLL_MS));
    }
  }

  // Resume a job that was running when the page was refreshed or closed.
  useEffect(() => {
    const jobId = openDraft ? null : sessionStorage.getItem(JOB_KEY);
    if (jobId) {
      setExtracting(true);
      setExtractStage("Picking up your extraction…");
      pollJob(jobId)
        .catch((err) => setExtractError(messageOf(err, "Extraction failed.")))
        .finally(() => {
          setExtracting(false);
          setExtractStage(null);
        });
    }
    return () => {
      polling.current.stopped = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleExtract() {
    if (!selectedFile) return;
    setExtracting(true);
    setExtractStage(null);
    setExtractError(null);
    try {
      const form = new FormData();
      form.append("image", selectedFile);
      form.append("dateHint", dateHint);
      // A persistent background job: a slow AI reading no longer has to fit
      // inside one HTTP request. A server that cannot queue answers inline.
      form.append("async", "true");

      const res = await authFetch(`${API_BASE}/schedule/extract-image?async=1`, {
        method: "POST",
        body: form,
        // The same photo + date sent twice (double click, retry) is one job.
        headers: { "Idempotency-Key": `${selectedFile.name}:${selectedFile.size}:${selectedFile.lastModified}:${dateHint}` },
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "Couldn't read this schedule image.");
      }
      if (data?.jobId && data?.jobState) {
        sessionStorage.setItem(JOB_KEY, data.jobId);
        setExtractStage(stageLabel(data.jobState, data.stage));
        await pollJob(data.jobId);
      } else {
        await applyExtraction(data);
      }
    } catch (err) {
      setExtractError(messageOf(err, "Extraction failed."));
    } finally {
      setExtracting(false);
      setExtractStage(null);
    }
  }

  // The sheet's own text needs no AI, so this is answered at once, with the
  // rows already saved as the date's draft. `tab` is the admin's pick when the
  // date did not settle it.
  async function handleReadSheet(tab?: string) {
    if (!selectedFile) return;
    setExtracting(true);
    setExtractStage("Reading the sheet…");
    setExtractError(null);
    try {
      const form = new FormData();
      form.append("file", selectedFile);
      form.append("date", dateHint);
      if (tab) form.append("tab", tab);

      const res = await authFetch(`${API_BASE}/schedule/import-excel`, { method: "POST", body: form });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(data?.error || "Couldn't read this workbook.");
      if (data.status === "choose-tab") {
        setTabChoice({ reason: data.reason, tabs: data.tabs || [] });
        return;
      }
      setTabChoice(null);
      openReview(
        {
          dateKey: data.scheduleDate,
          updatedAt: data.draft.updatedAt,
          rows: data.entries || [],
          source: data.draft.source,
          review: {
            sheet: {
              fileName: selectedFile.name,
              tab: data.tab,
              view: data.sheet,
              defaultSubjects: data.defaultSubjects || {},
            },
            warnings: Array.isArray(data.warnings) ? data.warnings : [],
            summary: data.summary ?? null,
          },
        },
        data.issues || []
      );
    } catch (err) {
      setExtractError(messageOf(err, "Couldn't read this workbook."));
    } finally {
      setExtracting(false);
      setExtractStage(null);
    }
  }

  /** Throw away the chosen date's draft, from the upload step. */
  async function discardHintDraft() {
    if (!hintDay?.draft) return;
    const { dateKey: date, draft: waiting } = hintDay;
    if (!confirm(`Discard the draft for ${dayLabel(date)}? What was fixed on it is lost.`)) return;
    try {
      await apiFetch(dayPath(date, `/draft?updatedAt=${encodeURIComponent(waiting.updatedAt)}`), { method: "DELETE" });
      setHintDay(hintDay.status === "published" ? { ...hintDay, draft: null } : null);
      toast.success("Draft discarded.");
    } catch (err) {
      toast.error(messageOf(err, "Could not discard the draft."));
    }
  }

  /** Read another file. The draft stays, until the next file replaces it. */
  async function startOver() {
    if (!overtaken && !(await saveNow())) return;
    setDateHint(saver.current?.dateKey ?? scheduleDate);
    saver.current = null;
    setDraft(null);
    setSelectedFile(null);
    setFilePreviewUrl(null);
    setTabChoice(null);
    setExtractError(null);
    setStep("upload");
  }

  /** Compare the draft, as the server has it now, with what is published. */
  async function comparePublished(note: string | null = null) {
    setBusy("comparing");
    setProblem(null);
    try {
      if (!(await saveNow())) return;
      const compared = (await apiFetch(dayPath(scheduleDate, "/preview"), {
        method: "POST",
        body: "{}",
      })) as DayPreview<ScheduleImportIssue>;
      // Saved by somebody else between our save and this: not what is on screen.
      if (compared.draftUpdatedAt !== saver.current?.updatedAt) {
        setOvertaken(true);
        setStep("review");
        return;
      }
      setIssues(compared.issues);
      if (!compared.valid) {
        setProblem("Some classes still have to be fixed.");
        setStep("review");
        return;
      }
      setPreview(compared);
      setConfirmed([]);
      setProblem(note);
      setStep("publish");
    } catch (err) {
      // No draft there any more: somebody published or discarded it.
      if ((err as { status?: number }).status === 404) setOvertaken(true);
      setProblem(messageOf(err, "Could not compare this draft with what is published."));
      setStep("review");
    } finally {
      setBusy(null);
    }
  }

  async function handlePublish() {
    if (!preview) return;
    setBusy("publishing");
    setProblem(null);
    try {
      const result = (await apiFetch(dayPath(scheduleDate, "/publish"), {
        method: "POST",
        body: JSON.stringify({
          draftUpdatedAt: preview.draftUpdatedAt,
          fromVersion: preview.publishedVersion,
          confirmed,
        }),
      })) as DayPublished;
      saver.current?.forget();
      saver.current = null;
      setPublished(result);
      setStep("done");
    } catch (err) {
      const code = refusalCode(err);
      if (code === "DAY_CHANGED") {
        await comparePublished("Someone else changed this date in the meantime. This is what publishing does now.");
        return;
      }
      if (code === "CONFIRMATION_NEEDED") {
        await comparePublished("Something below still needs confirming.");
        return;
      }
      if (code === "DRAFT_HAS_ERRORS") {
        setIssues((err as { data: { issues?: ScheduleImportIssue[] } }).data.issues ?? []);
      }
      if (code === "DRAFT_CHANGED") setOvertaken(true);
      if (code) setStep("review");
      setProblem(messageOf(err, "Failed to publish the schedule."));
    } finally {
      setBusy(null);
    }
  }

  async function handleClose() {
    if (extracting || busy) return;
    if (step === "done") return onPublished(scheduleDate);
    if (!saver.current) return onClose();
    if (!overtaken) {
      setBusy("closing");
      if (!(await saveNow())) {
        toast.warning("The last edits could not be saved. They are kept on this device until you open the draft again.");
      }
    }
    onClose(saver.current.dateKey);
  }

  const hasBlockingIssue = issues.some((i) => i.severity === "error");
  // A reading the server judged incomplete cannot be published in one click.
  // Publishing a timetable that was never fully read writes a day of classes
  // that silently never existed, and nothing downstream can tell that apart
  // from a genuinely quiet day — so the admin confirms first.
  const blockedByIncomplete = Boolean(found?.incomplete) && !incompleteAcknowledged;
  const unresolvedCount = entries.filter(
    (e) => e.needsReview || issues.some((i) => i.tempId === e.tempId && i.severity !== "info")
  ).length;
  // Rows that hold publishing back, as opposed to rows worth a second look.
  const blockedCount = entries.filter((e) =>
    issues.some((i) => i.tempId === e.tempId && i.severity === "error")
  ).length;

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-[100] flex items-center justify-center"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        <motion.div
          className="absolute inset-0 bg-black/50 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleClose}
        />
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          className={`relative bg-white w-full h-full sm:h-[92vh] sm:rounded-2xl shadow-xl border border-slate-200 overflow-hidden flex flex-col ${
            step === "review" ? "sm:w-[95vw] sm:max-w-[1600px]" : "sm:w-[95vw] sm:max-w-3xl"
          }`}
        >
          <div className="px-4 sm:px-5 py-2.5 border-b border-slate-200 flex items-center justify-between shrink-0">
            <h3 className="text-[15px] font-bold text-slate-800">
              {step === "review"
                ? sheet
                  ? "Review Schedule"
                  : "Review Extracted Schedule"
                : step === "publish"
                  ? "Publish Schedule"
                  : "Upload Schedule"}
              {step !== "upload" && (
                <span className="ml-2 text-[13px] font-normal text-slate-500">{dayLabel(scheduleDate)}</span>
              )}
            </h3>
            <button
              onClick={handleClose}
              disabled={extracting || busy !== null}
              aria-label="Close"
              className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 disabled:opacity-40"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-hidden flex flex-col">
            {step === "loading" && (
              <p className="flex flex-1 items-center justify-center text-sm text-slate-500">Opening the draft…</p>
            )}

            {step === "upload" && (
              <div className="flex-1 overflow-auto p-4 sm:p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Schedule date
                  </label>
                  <input
                    type="date"
                    value={dateHint}
                    disabled={extracting}
                    onChange={(e) => {
                      setDateHint(e.target.value);
                      setTabChoice(null);
                    }}
                    className="px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    {selectedFile && selectedKind === "excel"
                      ? "The workbook's tab with this date is read."
                      : "Excel: the tab with this date is read. Photo: a hint — the date printed on it is preferred when it's confidently detected."}
                  </p>
                </div>

                {hintDay?.draft && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
                    <p className="min-w-0 flex-1 basis-60">
                      <strong className="font-semibold">This date has a draft</strong> {draftLabel(hintDay.draft)} Reading a
                      new file replaces it.
                    </p>
                    <button
                      type="button"
                      onClick={() => loadDraft(hintDay.dateKey)}
                      disabled={extracting}
                      className="rounded-lg bg-amber-800 px-3 py-1.5 font-semibold text-white hover:bg-amber-900 disabled:opacity-60"
                    >
                      Continue draft
                    </button>
                    <button
                      type="button"
                      onClick={discardHintDraft}
                      disabled={extracting}
                      className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold hover:bg-amber-100 disabled:opacity-60"
                    >
                      Discard
                    </button>
                  </div>
                )}
                {hintDay?.status === "published" && !hintDay.draft && (
                  <p className="text-[13px] text-slate-600">
                    This date is published. A new file is compared with it, and publishing changes only what differs.
                  </p>
                )}
                {hintDay?.status === "unpublished" && !hintDay.draft && (
                  <p className="text-[13px] text-slate-600">
                    This date was unpublished. Publishing it again counts as a first publish: everyone with classes on it
                    is sent the whole day.
                  </p>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={(e) => {
                    if (e.target.files?.[0]) handleFileSelect(e.target.files[0]);
                    // So the same file, changed in Excel since, can be picked again.
                    e.target.value = "";
                  }}
                  accept=".xlsx,.jpg,.jpeg,.png,.webp,image/*,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  className="sr-only"
                />

                <div
                  className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
                    dragActive ? "border-emerald-500 bg-emerald-50" : "border-emerald-300"
                  }`}
                  onDragEnter={handleDrag}
                  onDragOver={handleDrag}
                  onDragLeave={handleDrag}
                  onDrop={handleDrop}
                >
                  {selectedFile ? (
                    <div className="space-y-4">
                      {filePreviewUrl ? (
                        <div className="max-w-2xl mx-auto relative rounded-lg overflow-hidden border-2 border-emerald-200 bg-slate-50">
                          <Image
                            src={filePreviewUrl}
                            alt="Schedule preview"
                            width={1200}
                            height={800}
                            unoptimized
                            style={{ objectFit: "contain" }}
                            className="w-full h-auto max-h-[420px] mx-auto"
                          />
                        </div>
                      ) : (
                        <TableCellsIcon className="mx-auto h-12 w-12 text-emerald-600" aria-hidden="true" />
                      )}
                      <div className="text-center">
                        <p className="text-sm font-medium text-emerald-700">{selectedFile.name}</p>
                        <p className="text-xs text-emerald-600">
                          {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                        </p>
                      </div>
                      <div className="flex items-center justify-center gap-3">
                        <button
                          onClick={() => fileInputRef.current?.click()}
                          className="px-4 py-2 text-sm text-emerald-600 hover:text-emerald-700 font-medium rounded-lg hover:bg-emerald-50 border border-emerald-200"
                        >
                          {selectedKind === "excel" ? "Change File" : "Change Photo"}
                        </button>
                        <button
                          onClick={() => {
                            if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
                            setFilePreviewUrl(null);
                            setSelectedFile(null);
                            setTabChoice(null);
                          }}
                          className="px-4 py-2 text-sm text-red-600 hover:text-red-700 font-medium rounded-lg hover:bg-red-50 border border-red-200"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="w-16 h-16 mx-auto bg-emerald-100 rounded-full flex items-center justify-center">
                        <DocumentArrowUpIcon className="w-8 h-8 text-emerald-600" />
                      </div>
                      <p className="text-sm font-medium text-slate-700">
                        Drag & drop the day&apos;s Excel sheet here, or a photo of it
                      </p>
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="px-4 py-2 text-sm bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-medium"
                      >
                        Browse Files
                      </button>
                      <p className="text-xs text-slate-500">
                        Excel (.xlsx) up to 10MB · JPG, PNG or WEBP up to 20MB
                      </p>
                    </div>
                  )}
                </div>

                {tabChoice && (
                  <SheetTabPicker
                    choice={tabChoice}
                    dateKey={dateHint}
                    disabled={extracting}
                    onPick={handleReadSheet}
                  />
                )}

                {extractError && (
                  <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 space-y-1">
                    <p className="text-sm text-red-700 font-medium">{extractError}</p>
                    <p className="text-xs text-red-600">
                      You can still add classes manually — close this and use &quot;Add Schedule&quot;.
                    </p>
                  </div>
                )}

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    onClick={handleClose}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-medium hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => (selectedKind === "excel" ? handleReadSheet() : handleExtract())}
                    disabled={!selectedFile || extracting || !dateHint}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-medium hover:bg-emerald-700 shadow-lg shadow-emerald-500/25 disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    {extracting ? (
                      <>
                        <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                        </svg>
                        {extractStage || "Reading schedule… this can take up to a minute"}
                      </>
                    ) : selectedFile && selectedKind === "excel" ? (
                      "Read Sheet"
                    ) : (
                      "Extract Schedule"
                    )}
                  </button>
                </div>
              </div>
            )}

            {step === "review" && (
              <>
                {/* What was DETECTED, always — not only when something was
                    rejected. A silent summary is what let a one-cell reading of
                    a 23-row timetable pass as a finished job. */}
                {sheet && found?.summary && (
                  <div className="shrink-0 border-b border-slate-200 bg-slate-50 px-4 sm:px-5 py-2 text-[12px] text-slate-700">
                    <p>{sheetFound(found.summary)}</p>
                    {warnings.length > 0 && (
                      <ul className="mt-1 max-h-24 list-inside list-disc overflow-auto text-amber-800">
                        {warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                {!sheet && found?.summary && (
                  <div
                    className={`shrink-0 mx-4 sm:mx-5 mt-3 rounded-lg border px-3 py-2 ${
                      found.incomplete
                        ? "border-red-300 bg-red-50"
                        : found.summary.needsReview > 0 || (found.rejectedCount ?? 0) > 0
                          ? "border-amber-300 bg-amber-50"
                          : "border-emerald-200 bg-emerald-50"
                    }`}
                  >
                    <p
                      className={`text-sm font-semibold ${
                        found.incomplete
                          ? "text-red-900"
                          : found.summary.needsReview > 0 || (found.rejectedCount ?? 0) > 0
                            ? "text-amber-900"
                            : "text-emerald-900"
                      }`}
                    >
                      {found.incomplete
                        ? "This reading looks incomplete"
                        : `Detected ${found.summary.sections} timetable section${
                            found.summary.sections === 1 ? "" : "s"
                          }`}
                    </p>
                    <ul className="mt-1 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-0.5 text-xs text-slate-700">
                      <li>{found.summary.sections} timetable sections</li>
                      <li>{found.summary.rowLabels} class/batch rows</li>
                      <li>{found.summary.timeColumns} time slots</li>
                      <li>{found.summary.populatedCells} populated cells</li>
                      <li>{found.summary.offCells} OFF cells ignored</li>
                      <li>{found.summary.rejectedCells} cells rejected</li>
                      <li className="font-medium text-emerald-800">
                        {found.summary.resolved} extracted
                      </li>
                      <li className="font-medium text-amber-800">
                        {found.summary.needsReview} need review
                      </li>
                      <li className="font-medium text-slate-800">
                        {found.summary.entries} entries total
                      </li>
                    </ul>
                    {warnings.length > 0 && (
                      <ul className="mt-1.5 list-inside list-disc text-xs text-slate-700">
                        {warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    )}
                    {found.incomplete && (
                      <label className="mt-2 flex items-start gap-2 text-xs text-red-900">
                        <input
                          type="checkbox"
                          checked={incompleteAcknowledged}
                          onChange={(e) => setIncompleteAcknowledged(e.target.checked)}
                          className="mt-0.5"
                        />
                        <span>
                          I have compared this against the photo and the classes above are correct.
                          Anything missing can be added with Add Row.
                        </span>
                      </label>
                    )}
                  </div>
                )}
                <div className="flex-1 overflow-hidden">
                  <ScheduleImportReviewPanel
                    imageUrl={found?.imageUrl ?? ""}
                    sheet={sheet}
                    date={scheduleDate}
                    onDateChange={setScheduleDate}
                    entries={entries}
                    onEntriesChange={setEntries}
                    issues={issues}
                    validating={saveState === "saving"}
                    batches={batches}
                    teachers={teachers}
                    timeSlots={visibleTimeSlots}
                    classLevels={classLevels}
                  />
                </div>
                <div className="shrink-0 border-t border-slate-200 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 text-[12px]">
                    <button
                      onClick={startOver}
                      disabled={busy !== null}
                      title="Read another file. This draft stays until the new file replaces it."
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-[13px] font-medium hover:bg-slate-50 disabled:opacity-50"
                    >
                      Start Over
                    </button>
                    <span role="status">
                      {overtaken ? (
                        <span className="font-medium text-red-700">
                          Someone else changed or published this draft in the meantime.
                        </span>
                      ) : problem ? (
                        <span className="font-medium text-red-700">{problem}</span>
                      ) : (
                        <span className="text-slate-500">{saveState === "saving" ? "Saving draft…" : "Draft saved"}</span>
                      )}
                    </span>
                    {overtaken ? (
                      <button
                        onClick={() => loadDraft(saver.current?.dateKey ?? scheduleDate)}
                        className="font-semibold text-emerald-700 underline hover:text-emerald-800"
                      >
                        Open the latest
                      </button>
                    ) : saveState === "failed" ? (
                      <button
                        onClick={saveNow}
                        className="font-semibold text-emerald-700 underline hover:text-emerald-800"
                      >
                        Try again
                      </button>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3">
                    {sheet && blockedCount > 0 ? (
                      <span className="text-[12px] font-medium text-red-700">
                        {blockedCount} {blockedCount === 1 ? "entry" : "entries"} to fix before publishing
                      </span>
                    ) : unresolvedCount > 0 ? (
                      <span className="text-[12px] text-amber-700">
                        {unresolvedCount} {unresolvedCount === 1 ? "entry needs" : "entries need"} review
                      </span>
                    ) : null}
                    <button
                      onClick={() => comparePublished()}
                      disabled={busy !== null || overtaken || hasBlockingIssue || blockedByIncomplete}
                      className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-[13px] font-semibold hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {busy === "comparing" ? "Comparing…" : "Publish…"}
                    </button>
                  </div>
                </div>
              </>
            )}

            {step === "publish" && preview && (
              <>
                <div className="flex-1 overflow-auto p-4 sm:p-6 space-y-4">
                  <DayConfirmations
                    confirmations={preview.confirmations}
                    ticked={confirmed}
                    onChange={setConfirmed}
                    disabled={busy !== null}
                  />
                  <DayChanges preview={preview} />
                </div>
                <div className="shrink-0 border-t border-slate-200 px-4 sm:px-5 py-3 flex flex-wrap items-center justify-end gap-3">
                  {problem && (
                    <span role="alert" className="mr-auto text-[13px] font-medium text-red-700">
                      {problem}
                    </span>
                  )}
                  <button
                    onClick={() => {
                      setProblem(null);
                      setStep("review");
                    }}
                    disabled={busy !== null}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-60"
                  >
                    Back to review
                  </button>
                  <button
                    onClick={handlePublish}
                    disabled={busy !== null || !allConfirmed(preview.confirmations, confirmed)}
                    className="px-5 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {busy ? "Publishing…" : "Publish"}
                  </button>
                </div>
              </>
            )}

            {step === "done" && (
              <div className="flex-1 overflow-auto p-6 sm:p-10 flex flex-col items-center justify-center text-center space-y-5">
                <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center">
                  <CheckCircleIcon className="w-9 h-9 text-emerald-600" />
                </div>
                <div>
                  <h4 className="text-lg font-bold text-slate-800">
                    {published?.changed ? `Published as version ${published.version}` : "Nothing changed"}
                  </h4>
                  <p className="text-sm text-slate-500 mt-1">{published && publishedSentence(published)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled
                    title="WhatsApp broadcast — coming in Phase 2"
                    className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-400 font-medium bg-slate-50 cursor-not-allowed"
                  >
                    Send to All (Phase 2)
                  </button>
                  <button
                    onClick={() => onPublished(scheduleDate)}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-medium hover:bg-emerald-700 shadow-lg shadow-emerald-500/25"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
