"use client";
/**
 * What the admin is asked before a date is published or a version restored: a
 * date that is over, one more than a week away, batches of different classes
 * sitting together. None of it is an error; each is ticked to go on. The server
 * asks the same and refuses a publish that does not answer it.
 */
import { AlertTriangle } from "lucide-react";
import type { Confirmation } from "@/lib/schedule/scheduleDays";

interface DayConfirmationsProps {
  confirmations: Confirmation[] | undefined;
  ticked: string[];
  onChange: (ticked: string[]) => void;
  disabled?: boolean;
}

export default function DayConfirmations({ confirmations, ticked, onChange, disabled }: DayConfirmationsProps) {
  if (!confirmations?.length) return null;
  return (
    <fieldset className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-950">
      <legend className="flex items-center gap-1.5 px-1 font-semibold">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        Confirm before publishing
      </legend>
      <ul className="space-y-1.5">
        {confirmations.map(({ rule, message }) => (
          <li key={rule}>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5"
                disabled={disabled}
                checked={ticked.includes(rule)}
                onChange={(event) =>
                  onChange(event.target.checked ? [...ticked, rule] : ticked.filter((other) => other !== rule))
                }
              />
              <span>{message}</span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
