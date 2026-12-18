"use client";
/**
 * Every version a date was published as, newest first, and putting one back.
 * Restoring publishes that version's classes again as a new version, so nothing
 * is lost by it, and first shows what changes and who is told, as publishing does.
 */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { apiFetch } from "@/lib/api";
import {
  allConfirmed,
  canRestore,
  dayPath,
  publishedSentence,
  refusalCode,
  versionDetail,
  versionLabel,
  type DayPreview,
  type DayPublished,
  type DayVersion,
} from "@/lib/schedule/scheduleDays";
import { dayLabel } from "@/lib/schedule/sheetImport";
import DayChanges from "./DayChanges";
import DayConfirmations from "./DayConfirmations";
import type { ScheduleImportIssue } from "./ScheduleImportReviewPanel";

interface ScheduleVersionsPanelProps {
  dateKey: string;
  onClose: () => void;
  onRestored: () => void;
}

const messageOf = (error: unknown, fallback: string) => (error as Error)?.message || fallback;

export default function ScheduleVersionsPanel({ dateKey, onClose, onRestored }: ScheduleVersionsPanelProps) {
  const [versions, setVersions] = useState<DayVersion[] | null>(null);
  const [error, setError] = useState("");
  const [chosen, setChosen] = useState<{ version: number; preview: DayPreview<ScheduleImportIssue> } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [confirmed, setConfirmed] = useState<string[]>([]);

  useEffect(() => {
    let current = true;
    apiFetch(dayPath(dateKey, "/versions"))
      .then((found) => current && setVersions(Array.isArray(found) ? (found as DayVersion[]) : []))
      .catch((err) => current && setError(messageOf(err, "Could not read the versions.")));
    return () => {
      current = false;
    };
  }, [dateKey]);

  const look = async (version: number) => {
    setBusy(version);
    setError("");
    try {
      const preview = (await apiFetch(dayPath(dateKey, "/preview"), {
        method: "POST",
        body: JSON.stringify({ version }),
      })) as DayPreview<ScheduleImportIssue>;
      setChosen({ version, preview });
      setConfirmed([]);
    } catch (err) {
      setError(messageOf(err, "Could not compare this version."));
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    if (!chosen) return;
    setBusy(chosen.version);
    setError("");
    try {
      const result = (await apiFetch(dayPath(dateKey, "/restore"), {
        method: "POST",
        body: JSON.stringify({ version: chosen.version, fromVersion: chosen.preview.publishedVersion, confirmed }),
      })) as DayPublished;
      toast.success(
        result.changed
          ? `Version ${chosen.version} restored as version ${result.version}. ${publishedSentence(result)}`
          : "Nothing changed.",
      );
      onRestored();
    } catch (err) {
      if (refusalCode(err) === "CONFIRMATION_NEEDED") {
        // Something new to confirm (the date moved into the past meanwhile): ask again.
        await look(chosen.version);
        setError(messageOf(err, "Something still needs confirming."));
        return;
      }
      // Somebody changed the day since: the comparison is out of date.
      setChosen(null);
      setError(messageOf(err, "Could not restore this version."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open && busy === null) onClose();
      }}
      wide
      title={chosen ? `Restore version ${chosen.version}` : "Versions"}
      description={dayLabel(dateKey)}
    >
      {error && (
        <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {chosen ? (
        <div className="space-y-5">
          <DayConfirmations
            confirmations={chosen.preview.confirmations}
            ticked={confirmed}
            onChange={setConfirmed}
            disabled={busy !== null}
          />
          <DayChanges preview={chosen.preview} />
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setChosen(null)}
              disabled={busy !== null}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              Back
            </button>
            <button
              type="button"
              onClick={restore}
              disabled={
                busy !== null || !chosen.preview.changed || !allConfirmed(chosen.preview.confirmations, confirmed)
              }
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {busy !== null ? "Restoring…" : `Restore version ${chosen.version}`}
            </button>
          </div>
        </div>
      ) : versions === null ? (
        !error && <p className="text-sm text-slate-500">Reading the versions…</p>
      ) : versions.length === 0 ? (
        <p className="text-sm text-slate-600">
          This date&apos;s classes were saved before versions were kept. They become version 1 with the next change to the
          date.
        </p>
      ) : (
        <ol className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {versions.map((version, i) => (
            <li key={version.version} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5">
              <span className="w-8 text-sm font-semibold text-slate-900">v{version.version}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-slate-800">{versionLabel(version)}</span>
                <span className="block text-[12px] text-slate-500">{versionDetail(version)}</span>
              </span>
              {i === 0 && version.action === "unpublish" ? (
                <span className="text-[12px] font-semibold text-slate-500">Weekly timetable shown</span>
              ) : i === 0 ? (
                <span className="text-[12px] font-semibold text-emerald-700">Shown now</span>
              ) : !canRestore(version) ? null : (
                <button
                  type="button"
                  onClick={() => look(version.version)}
                  disabled={busy !== null}
                  className="rounded-lg border border-slate-300 px-3 py-1 text-[13px] font-semibold text-slate-700 hover:border-emerald-400 hover:text-emerald-700 disabled:opacity-60"
                >
                  {busy === version.version ? "Comparing…" : "Restore"}
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}
