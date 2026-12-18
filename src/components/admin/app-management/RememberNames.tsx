"use client";
/**
 * "Remember this": after the admin says what an unknown name on the sheet
 * means, offers to save it as a short name, so the next sheet is read without
 * asking. A refusal (the name is already another teacher's) is shown here.
 */
import { useState } from "react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import { normalizeLabel } from "@/lib/schedule/aliases";
import { saveName, type NameOffer } from "@/lib/schedule/rememberName";

interface RememberNamesProps {
  offers: NameOffer[];
  /** Other rows with the same name, still waiting for an answer. */
  alsoIn: (offer: NameOffer) => number;
  onRemembered: (offer: NameOffer) => void;
  onDismiss: (offer: NameOffer) => void;
}

const keyOf = (offer: NameOffer) => `${offer.kind} ${normalizeLabel(offer.printed)}`;

export default function RememberNames({ offers, alsoIn, onRemembered, onDismiss }: RememberNamesProps) {
  const [saving, setSaving] = useState("");
  const [refused, setRefused] = useState<{ key: string; targetId: string; message: string } | null>(null);

  if (!offers.length) return null;

  const remember = async (offer: NameOffer) => {
    const key = keyOf(offer);
    setSaving(key);
    setRefused(null);
    try {
      await saveName(offer, apiFetch);
      toast.success(`“${offer.printed}” will be read as ${offer.targetName} from now on.`);
      onRemembered(offer);
    } catch (err) {
      setRefused({ key, targetId: offer.targetId, message: (err as Error).message || "Could not save this name." });
    } finally {
      setSaving("");
    }
  };

  return (
    <ul className="max-h-32 shrink-0 divide-y divide-sky-100 overflow-auto border-b border-sky-200 bg-sky-50" aria-live="polite">
      {offers.map((offer) => {
        const key = keyOf(offer);
        const others = alsoIn(offer);
        return (
          <li key={key} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 text-[12px] text-sky-900">
            <span>
              “{offer.printed}” is <strong className="font-semibold">{offer.targetName}</strong>.
              {others > 0 && ` ${others} other ${others === 1 ? "row says" : "rows say"} the same and will be filled in too.`}
            </span>
            <button
              type="button"
              onClick={() => remember(offer)}
              disabled={saving !== ""}
              className="rounded bg-sky-700 px-2.5 py-1 font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
            >
              {saving === key ? "Saving…" : "Remember this"}
            </button>
            <button
              type="button"
              onClick={() => onDismiss(offer)}
              disabled={saving === key}
              className="rounded px-1.5 py-1 font-medium text-sky-800 hover:bg-sky-100 disabled:opacity-60"
            >
              Just this time
            </button>
            {refused?.key === key && refused.targetId === offer.targetId && (
              <span role="alert" className="basis-full font-medium text-red-700">
                {refused.message}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
