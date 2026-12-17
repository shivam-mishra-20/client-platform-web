"use client";
/** The workbook's tabs, when the date alone does not say which one to import. */
import { dayLabel, tabQuestion, type TabChoice } from "@/lib/schedule/sheetImport";

interface SheetTabPickerProps {
  choice: TabChoice;
  dateKey: string;
  disabled: boolean;
  onPick: (tab: string) => void;
}

export default function SheetTabPicker({ choice, dateKey, disabled, onPick }: SheetTabPickerProps) {
  return (
    <section aria-label="Choose a tab" className="rounded-lg border border-amber-300 bg-amber-50 p-3">
      <p className="text-sm font-medium text-amber-900">{tabQuestion(choice.reason, dateKey)}</p>
      <ul className="mt-2 max-h-72 space-y-1.5 overflow-auto">
        {choice.tabs.map((tab) => (
          <li key={tab.name}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(tab.name)}
              className={`w-full rounded-lg border bg-white px-3 py-2 text-left hover:border-emerald-500 hover:bg-emerald-50 disabled:opacity-60 ${
                tab.dates.includes(dateKey) ? "border-emerald-400" : "border-slate-200"
              }`}
            >
              <span className="text-sm font-semibold text-slate-800">{tab.name}</span>{" "}
              <span className="ml-1 text-xs text-slate-500">
                {tab.dates.length ? `dated ${tab.dates.map(dayLabel).join(" and ")}` : "no date"}
              </span>
              {tab.batchLabels.length > 0 && (
                <span className="mt-0.5 block truncate text-xs text-slate-500">starts with {tab.batchLabels.join(", ")}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
