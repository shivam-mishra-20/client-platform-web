"use client";
/**
 * What publishing a draft, or restoring a version, would do: how many classes
 * are new, changed and removed, and each message that will be sent, word for
 * word, before anyone gets it.
 */
import { AlertTriangle } from "lucide-react";
import { changeLabel, previewSentence, type DayMessage, type DayPreview } from "@/lib/schedule/scheduleDays";
import type { ScheduleImportIssue } from "./ScheduleImportReviewPanel";

export default function DayChanges({ preview }: { preview: DayPreview<ScheduleImportIssue> }) {
  const { summary, messages } = preview;
  // For a version being restored: it is not refused for these, so they are said here.
  const problems = Array.from(new Set(preview.issues.filter((i) => i.severity === "error").map((i) => i.message)));

  return (
    <div className="space-y-4 text-sm text-slate-700">
      <div>
        {preview.changed && summary && (
          <p className="text-base font-semibold text-slate-900">
            {changeLabel(summary)}
            {summary.unchanged ? (
              <span className="font-normal text-slate-500">, {summary.unchanged} unchanged</span>
            ) : null}
          </p>
        )}
        <p className="mt-0.5">{previewSentence(preview)}</p>
      </div>

      {problems.length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
          <p className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            As things stand now, check this first
          </p>
          <ul className="mt-1 list-inside list-disc">
            {problems.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      )}

      {preview.changed && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Audience
            title="Batches to notify"
            nobody="No batch is notified."
            messages={messages.batches.map((m) => ({ ...m, key: `${m.classLevel}|${m.batch}`, to: m.label }))}
          />
          <Audience
            title="Teachers to notify"
            nobody="No teacher is notified."
            messages={messages.teachers.map((m) => ({ ...m, key: m.teacherId, to: m.name }))}
          />
        </div>
      )}
    </div>
  );
}

function Audience({
  title,
  nobody,
  messages,
}: {
  title: string;
  nobody: string;
  messages: (DayMessage & { key: string; to: string })[];
}) {
  return (
    <section>
      <h5 className="text-[13px] font-semibold text-slate-900">
        {title} ({messages.length})
      </h5>
      {messages.length === 0 ? (
        <p className="mt-1 text-[13px] text-slate-500">{nobody}</p>
      ) : (
        <ul className="mt-1 divide-y divide-slate-100 rounded-lg border border-slate-200">
          {messages.map((message) => (
            <li key={message.key}>
              <details>
                <summary className="cursor-pointer px-3 py-1.5 text-[13px] hover:bg-slate-50">
                  {message.to}
                  <span className="text-slate-400">
                    {" "}
                    · {message.lines.length} {message.lines.length === 1 ? "line" : "lines"}
                  </span>
                </summary>
                <div className="border-t border-slate-100 bg-slate-50 px-3 py-2 text-[12px]">
                  <p className="font-semibold">{message.title}</p>
                  {message.lines.map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
