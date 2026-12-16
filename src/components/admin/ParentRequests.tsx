"use client";

/**
 * Parents and the students they follow.
 *
 * A parent registers by proving a child: the student's code and the phone
 * number on the student's account. That opens a PENDING link, and nothing
 * about the child is visible to the parent until an administrator confirms it.
 * Confirming also opens the parent's account — which is why parents do not
 * appear in the ordinary approval list.
 *
 * The server answers only for this administrator's own institute, and only
 * with the `guardians.manage` permission; the list and every action are scoped
 * by the signed-in session, never by the page.
 *
 *   compact   pending requests only (embedded in Pending Registrations)
 *   full      pending / confirmed / removed, with remove for confirmed links
 */

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import { InlineLoader } from "@/components/ElegantLoader";

type LinkStatus = "pending" | "verified" | "revoked";

interface GuardianLink {
  id: string;
  status: LinkStatus;
  requestedAt?: string;
  verifiedAt?: string;
  parent: { id: string; name?: string; email?: string; phone?: string; status?: string } | null;
  student: { id: string; name?: string; studentCode?: string; classLevel?: string; batch?: string } | null;
}

const FILTERS: { value: LinkStatus; label: string }[] = [
  { value: "pending", label: "Waiting for confirmation" },
  { value: "verified", label: "Confirmed" },
  { value: "revoked", label: "Removed" },
];

export default function ParentRequests({ mode = "compact" }: { mode?: "compact" | "full" }) {
  const [status, setStatus] = useState<LinkStatus>("pending");
  const [links, setLinks] = useState<GuardianLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = (await apiFetch(`/guardian-links?status=${status}`)) as { links?: GuardianLink[] };
      setLinks(data?.links ?? []);
    } catch (err) {
      const e = err as { status?: number; message?: string };
      setError(e.status === 403 ? "Your role cannot review parent requests." : e.message ?? "Could not load parent requests.");
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (link: GuardianLink, action: "verify" | "revoke") => {
    const parent = link.parent?.name ?? "this parent";
    const student = link.student?.name ?? "this student";
    const question =
      action === "verify"
        ? `Confirm ${parent} as a parent or guardian of ${student}? They will see ${student}'s published results.`
        : link.status === "verified"
          ? `Remove ${parent}'s link to ${student}? They lose access at once and would have to ask again.`
          : `Reject ${parent}'s request to follow ${student}?`;
    if (!confirm(question)) return;
    setBusy(link.id);
    try {
      await apiFetch(`/guardian-links/${link.id}/${action}`, { method: "POST" });
      toast.success(action === "verify" ? `${parent} is now linked to ${student}` : "Link removed");
      setLinks((prev) => prev.filter((l) => l.id !== link.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "That did not work");
    } finally {
      setBusy(null);
    }
  };

  const full = mode === "full";

  return (
    <section className={full ? "" : "mt-10"}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Parent requests</h2>
          <p className="text-sm text-slate-500 mt-1">
            Each parent proved the student&apos;s code and registered phone number. Confirm only people your
            institute knows as that student&apos;s parent or guardian.
          </p>
        </div>
        {full ? (
          <select
            aria-label="Show"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            value={status}
            onChange={(e) => setStatus(e.target.value as LinkStatus)}
          >
            {FILTERS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      <div className="mt-4">
        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 flex items-center gap-3 text-slate-600">
            <InlineLoader /> Loading parent requests...
          </div>
        ) : error ? (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 text-sm text-slate-600">{error}</div>
        ) : links.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 text-sm text-slate-500">
            {status === "pending" ? "No parent is waiting for confirmation." : "None."}
          </div>
        ) : (
          <div className="grid gap-3">
            {links.map((link) => (
              <div
                key={link.id}
                className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 flex flex-col lg:flex-row lg:items-center gap-4"
              >
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium uppercase tracking-wide text-violet-600">Parent</div>
                  <div className="font-semibold text-slate-900 break-words">{link.parent?.name ?? "Account removed"}</div>
                  <div className="text-sm text-slate-500 break-words">
                    {[link.parent?.email, link.parent?.phone].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium uppercase tracking-wide text-emerald-600">Student</div>
                  <div className="font-semibold text-slate-900 break-words">{link.student?.name ?? "Account removed"}</div>
                  <div className="text-sm text-slate-500">
                    {[link.student?.studentCode && `Code ${link.student.studentCode}`, link.student?.classLevel, link.student?.batch]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                <div className="flex gap-2">
                  {link.status === "pending" ? (
                    <button
                      onClick={() => void decide(link, "verify")}
                      disabled={busy === link.id}
                      className="px-4 py-2 bg-emerald-600 text-white font-medium rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                    >
                      {busy === link.id ? <InlineLoader /> : "Confirm"}
                    </button>
                  ) : null}
                  {link.status !== "revoked" ? (
                    <button
                      onClick={() => void decide(link, "revoke")}
                      disabled={busy === link.id}
                      className="px-4 py-2 border border-red-200 text-red-600 font-medium rounded-lg hover:bg-red-50 disabled:opacity-50 transition-colors"
                    >
                      {link.status === "pending" ? "Reject" : "Remove"}
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">Removed</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
