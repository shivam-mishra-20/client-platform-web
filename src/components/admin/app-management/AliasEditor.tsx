"use client";
/**
 * A list of short names: each one removable, and a box to add another.
 *
 * Used for batches, teachers, rooms and subjects — the labels the daily sheet
 * uses for them. It holds no list of its own: `onAdd` and `onRemove` change
 * (or save) the caller's, and a message they throw is shown under the box.
 */
import { useState } from "react";
import { withAlias } from "@/lib/schedule/aliases";

interface AliasEditorProps {
  aliases: string[];
  /** Who the short names belong to; read out by screen readers. */
  of: string;
  onAdd: (alias: string) => void | Promise<void>;
  onRemove: (alias: string) => void | Promise<void>;
  placeholder?: string;
  disabled?: boolean;
}

export default function AliasEditor({ aliases, of, onAdd, onRemove, placeholder, disabled }: AliasEditorProps) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const locked = busy || Boolean(disabled);

  const run = async (change: () => void | Promise<void>, done?: () => void) => {
    setError("");
    setBusy(true);
    try {
      await change();
      done?.();
    } catch (err) {
      setError((err as Error).message || "Could not save the short name.");
    } finally {
      setBusy(false);
    }
  };

  const add = () => {
    const next = withAlias(aliases, typed);
    if (next.error !== undefined) {
      setError(next.error);
      return;
    }
    run(() => onAdd(next.aliases[next.aliases.length - 1]), () => setTyped(""));
  };

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-1.5">
        {aliases.map((alias) => (
          <span
            key={alias}
            className="inline-flex items-center gap-1 max-w-full rounded-full border border-slate-200 bg-slate-50 pl-2.5 pr-1 py-0.5 text-xs text-slate-700"
          >
            <span className="truncate">{alias}</span>
            <button
              type="button"
              disabled={locked}
              onClick={() => run(() => onRemove(alias))}
              className="rounded-full px-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
              aria-label={`Remove the short name "${alias}" from ${of}`}
              title="Remove"
            >
              ×
            </button>
          </span>
        ))}
        <input
          type="text"
          value={typed}
          disabled={locked}
          onChange={(e) => {
            setTyped(e.target.value);
            if (error) setError("");
          }}
          onKeyDown={(e) => {
            // Enter adds the name; it never submits a form around this box.
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (typed.trim()) add();
          }}
          placeholder={placeholder ?? "Add a short name"}
          aria-label={`New short name for ${of}`}
          className="w-36 min-w-0 rounded border border-slate-300 px-2 py-1 text-xs focus:ring-1 focus:ring-emerald-500 disabled:bg-slate-50"
        />
        <button
          type="button"
          disabled={locked || !typed.trim()}
          onClick={add}
          className="rounded bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-200 disabled:opacity-40"
        >
          Add
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
