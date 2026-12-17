"use client";
/**
 * The tab an Excel import was read from, as it looks in the file: letters and
 * row numbers, merged cells as one. Read-only. A cell that became a class can
 * be clicked to find its row in the review beside it.
 */
import { useEffect, useRef } from "react";
import type { SheetView } from "@/lib/schedule/sheetImport";

export type SheetCellState = "valid" | "review" | "conflict";

interface ImportedSheetGridProps {
  view: SheetView;
  /** Cell → how its class stands. A cell that made no class is not in it. */
  states: Map<string, SheetCellState>;
  activeRef: string;
  onPick: (ref: string) => void;
}

const STATE_CLASS: Record<SheetCellState, string> = {
  valid: "bg-white text-slate-800 hover:bg-emerald-50",
  review: "bg-amber-50 text-amber-900 hover:bg-amber-100",
  conflict: "bg-red-50 text-red-800 hover:bg-red-100",
};

const EDGE = "border border-slate-200 px-1.5 py-1";
const RULER = `${EDGE} bg-slate-100 text-center text-[10px] font-medium text-slate-400`;

export default function ImportedSheetGrid({ view, states, activeRef, onPick }: ImportedSheetGridProps) {
  const activeCell = useRef<HTMLTableCellElement>(null);

  useEffect(() => {
    activeCell.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeRef]);

  return (
    <table className="border-collapse bg-white text-[11px] leading-snug">
      <thead>
        <tr>
          <th className={RULER} aria-hidden="true" />
          {view.columns.map((letter) => (
            <th key={letter} scope="col" className={RULER}>
              {letter}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {view.rows.map((row) => (
          <tr key={row.number}>
            <th scope="row" className={RULER}>
              {row.number}
            </th>
            {row.cells.map((cell) => {
              const state = states.get(cell.ref);
              const active = cell.ref === activeRef;
              return (
                <td
                  key={cell.ref}
                  ref={active ? activeCell : undefined}
                  colSpan={cell.colSpan}
                  rowSpan={cell.rowSpan}
                  className={`${EDGE} min-w-[84px] max-w-[220px] align-middle ${
                    cell.head
                      ? "bg-slate-50 font-semibold text-slate-700"
                      : state
                        ? STATE_CLASS[state]
                        : "bg-white text-slate-400"
                  } ${active ? "outline outline-2 -outline-offset-1 outline-sky-500" : ""}`}
                >
                  {state ? (
                    <button
                      type="button"
                      onClick={() => onPick(cell.ref)}
                      className="w-full text-left"
                      title={`${cell.ref}: show this class`}
                    >
                      {cell.text}
                    </button>
                  ) : (
                    cell.text
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
