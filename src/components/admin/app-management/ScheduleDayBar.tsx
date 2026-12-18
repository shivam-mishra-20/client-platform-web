"use client";
/**
 * Where the date on the Schedule page stands: published as which version, when
 * and by whom (or unpublished), and the draft somebody is working on, with the
 * way back into it. A published date can be unpublished from here.
 */
import { History, PencilLine, Undo2 } from "lucide-react";
import { draftLabel, publishedLabel, type DayStatus } from "@/lib/schedule/scheduleDays";

interface ScheduleDayBarProps {
  day: DayStatus | null;
  /** The date's status could not be read. */
  failed: boolean;
  /** It is published with no classes, which an empty grid does not say. */
  empty: boolean;
  onContinueDraft: () => void;
  onShowVersions: () => void;
  /** Asks first; absent where the date cannot be unpublished from here. */
  onUnpublish?: () => void;
  unpublishing?: boolean;
}

const buttonCls =
  "inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[13px] font-semibold text-slate-700 hover:border-emerald-400 hover:text-emerald-700";

export default function ScheduleDayBar({
  day,
  failed,
  empty,
  onContinueDraft,
  onShowVersions,
  onUnpublish,
  unpublishing,
}: ScheduleDayBarProps) {
  if (failed) {
    return (
      <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500">
        Could not read whether this date is published.
      </p>
    );
  }
  const published = day?.status === "published";
  // Its versions are kept after it was taken back.
  const hasVersions = published || day?.status === "unpublished";
  const { title, detail } = publishedLabel(day);

  return (
    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-sm" aria-live="polite">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
        <span
          className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
            published ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
          }`}
        >
          {title}
        </span>
        <span className="text-slate-600">
          {detail}
          {published && empty && " · No classes on this date"}
        </span>
        {hasVersions && (
          <div className="ml-auto flex flex-wrap gap-2">
            {published && onUnpublish && (
              <button type="button" onClick={onUnpublish} disabled={unpublishing} className={`${buttonCls} disabled:opacity-60`}>
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                {unpublishing ? "Unpublishing…" : "Unpublish this date"}
              </button>
            )}
            <button type="button" onClick={onShowVersions} className={buttonCls}>
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              Versions
            </button>
          </div>
        )}
      </div>
      {day?.draft && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[12px] font-semibold text-amber-900">Draft</span>
          <span className="text-slate-600">
            {draftLabel(day.draft)}
            {published && " Students still see the published classes."}
          </span>
          <button type="button" onClick={onContinueDraft} className={`ml-auto ${buttonCls}`}>
            <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
            Continue draft
          </button>
        </div>
      )}
    </div>
  );
}
