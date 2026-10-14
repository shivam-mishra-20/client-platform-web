import { get, set, del, keys } from "idb-keyval";
import { apiFetch } from "./api";

export type SyncStatus = "saving" | "saved" | "offline" | "syncing" | "synced" | "retrying";

export interface QueuedAnswer {
  questionId: string;
  payload: Record<string, unknown>;
  clientSeq: number;
  clientTs: number;
}

const seqKey = (attemptId: string) => `ans-seq:${attemptId}`;
const recordKey = (attemptId: string, questionId: string) => `ans:${attemptId}:${questionId}`;
const recordPrefix = (attemptId: string) => `ans:${attemptId}:`;

/**
 * Whether a failed write is worth sending again.
 *
 *   no status        the request never got an answer (offline, DNS, CORS, a
 *                    dropped connection)
 *   401              the session lapsed mid-exam. `apiFetch` already tried to
 *                    refresh it; if that failed the student is sent to sign in,
 *                    and the answer must still be here when they come back
 *   408 / 425 / 429  the server, or something in front of it, asked us to wait
 *   5xx              the server, or a proxy in front of it, is down or overloaded
 *
 * Every other answer from the server (400, 403, 404, 409, 422, …) is a verdict
 * on THIS write — the attempt is closed, the question is not in it — and the
 * same write would be refused identically however often it was sent.
 */
export function isRetryableFailure(status: number | undefined): boolean {
  if (typeof status !== "number" || status === 0) return true;
  if (status === 401 || status === 408 || status === 425 || status === 429) return true;
  return status >= 500;
}

/**
 * Delays between automatic retries after a temporary failure. Bounded on
 * purpose: when the series runs out the queue simply waits (it is in
 * IndexedDB), and the next answer, a reconnect or the submit starts a new one.
 */
const RETRY_DELAYS_MS = [2_000, 4_000, 8_000, 15_000, 30_000, 30_000, 30_000, 30_000];

function browserOffline(): boolean {
  return typeof navigator !== "undefined" && !navigator.onLine;
}

// One offline-first answer queue per attempt: every change is written to
// IndexedDB immediately (before any network call), then opportunistically
// synced to the server. Survives refresh/crash/offline periods — the queue is
// the source of truth for "what has this student answered locally" until the
// server confirms it, at which point the local record is dropped.
class AttemptAnswerSync {
  private attemptId: string;
  private listeners = new Set<(s: SyncStatus) => void>();
  private status: SyncStatus = "synced";
  private draining = false;
  private debounceTimers: Record<string, ReturnType<typeof setTimeout>> = {};
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryAttempt = 0;
  private seqCounter = 0;
  private seqReady: Promise<void>;

  constructor(attemptId: string) {
    this.attemptId = attemptId;
    this.seqReady = get(seqKey(attemptId)).then((v) => {
      this.seqCounter = typeof v === "number" ? v : 0;
    });
    if (typeof window !== "undefined") {
      window.addEventListener("online", () => void this.drain({ reconnect: true }));
    }
  }

  onStatusChange(cb: (s: SyncStatus) => void): () => void {
    this.listeners.add(cb);
    cb(this.status);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private setStatus(s: SyncStatus) {
    this.status = s;
    this.listeners.forEach((cb) => cb(s));
  }

  /**
   * Never hand out a sequence number the server has already seen.
   *
   * The server skips any write whose `clientSeq` is lower than the one it
   * stored for that question, and still answers 200. The counter here lives in
   * this browser's IndexedDB, so on another device — or after the browser's
   * storage was cleared — it would restart at 1, and every change to a
   * question answered earlier would be silently ignored. Called with the
   * highest `clientSeq` in the server's copy of the attempt before any answer
   * can be made; the next answer then carries a higher number.
   */
  async seedSequence(serverMax: number): Promise<void> {
    await this.seqReady;
    let floor = Number.isFinite(serverMax) ? Math.floor(serverMax) : 0;
    for (const record of await this.listPending()) {
      if (record.clientSeq > floor) floor = record.clientSeq;
    }
    if (floor > this.seqCounter) {
      this.seqCounter = floor;
      try {
        await set(seqKey(this.attemptId), this.seqCounter);
      } catch {
        // The in-memory counter is already correct for this page.
      }
    }
  }

  private async nextSeq(): Promise<number> {
    await this.seqReady;
    this.seqCounter += 1;
    await set(seqKey(this.attemptId), this.seqCounter);
    return this.seqCounter;
  }

  // Write-through: persists locally FIRST, then schedules a debounced network
  // sync. Called on every keystroke/selection — never lost even if the tab
  // closes before the debounce fires.
  async queueAnswer(questionId: string, payload: Record<string, unknown>): Promise<void> {
    const clientSeq = await this.nextSeq();
    const record: QueuedAnswer = { questionId, payload, clientSeq, clientTs: Date.now() };
    await set(recordKey(this.attemptId, questionId), record);
    this.setStatus(browserOffline() ? "offline" : "saving");
    if (this.debounceTimers[questionId]) clearTimeout(this.debounceTimers[questionId]);
    this.debounceTimers[questionId] = setTimeout(() => {
      delete this.debounceTimers[questionId];
      void this.drain();
    }, 800);
  }

  async listPending(): Promise<QueuedAnswer[]> {
    const allKeys = await keys();
    const prefix = recordPrefix(this.attemptId);
    const relevant = allKeys.filter((k) => typeof k === "string" && k.startsWith(prefix)) as string[];
    const records = await Promise.all(relevant.map((k) => get<QueuedAnswer>(k)));
    return records
      .filter((r): r is QueuedAnswer => !!r)
      .sort((a, b) => a.clientSeq - b.clientSeq);
  }

  /**
   * Remove a record the server has dealt with — but only if it is still the
   * record that was sent. A change the student made while that request was in
   * flight replaced it under the same key, and deleting by key alone would
   * throw the newer answer away unsent.
   */
  private async dropIfUnchanged(record: QueuedAnswer): Promise<void> {
    const key = recordKey(this.attemptId, record.questionId);
    const current = await get<QueuedAnswer>(key);
    if (current && current.clientSeq === record.clientSeq) await del(key);
  }

  private scheduleRetry() {
    if (this.retryTimer || typeof window === "undefined") return;
    if (this.retryAttempt >= RETRY_DELAYS_MS.length) return;
    const delay = RETRY_DELAYS_MS[this.retryAttempt];
    this.retryAttempt += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.drain({ fromRetry: true });
    }, delay);
  }

  private resetRetry() {
    this.retryAttempt = 0;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  // Drains the local queue in clientSeq order. Stops (leaving the rest queued)
  // on the first temporary failure so ordering is preserved, and retries on a
  // bounded backoff; a server verdict on one write (attempt finished, etc.)
  // drops that one item since retrying can't help. `reconnect: true` labels the
  // terminal success state "All Changes Synced" (a batch came back online) vs.
  // "Saved" (one debounced write landed).
  async drain(opts?: { reconnect?: boolean; fromRetry?: boolean }): Promise<void> {
    if (this.draining) return;
    // A new reason to try — an answer, a reconnect, the submit — starts a
    // fresh retry series rather than waiting out the previous one.
    if (!opts?.fromRetry) this.resetRetry();
    if (browserOffline()) {
      this.setStatus("offline");
      return;
    }
    this.draining = true;
    this.setStatus(opts?.reconnect ? "syncing" : "saving");
    let again = false;
    try {
      const pending = await this.listPending();
      for (const record of pending) {
        try {
          await apiFetch(`/attempts/${this.attemptId}/answer`, {
            method: "POST",
            body: JSON.stringify({
              questionId: record.questionId,
              ...record.payload,
              clientSeq: record.clientSeq,
              clientTs: record.clientTs,
            }),
          });
          await this.dropIfUnchanged(record);
        } catch (e: unknown) {
          const status = (e as { status?: number } | undefined)?.status;
          if (isRetryableFailure(status)) {
            // Temporary — keep this and everything after it, in order, and
            // try again later. Nothing is discarded.
            this.setStatus(browserOffline() ? "offline" : "retrying");
            this.scheduleRetry();
            return;
          }
          // The server refused this write on its merits — this specific write
          // can't succeed by retrying, drop it and keep draining the rest.
          await this.dropIfUnchanged(record);
        }
      }
      const remaining = await this.listPending();
      if (remaining.length) {
        // Written while this pass was in flight; send them on the next pass
        // rather than leaving them for an unrelated trigger.
        again = true;
        this.setStatus(browserOffline() ? "offline" : "syncing");
      } else {
        this.resetRetry();
        this.setStatus(opts?.reconnect ? "synced" : "saved");
      }
    } finally {
      this.draining = false;
    }
    if (again) setTimeout(() => void this.drain({ reconnect: opts?.reconnect }), 50);
  }

  // Bounded best-effort drain used right before submit. Returns whatever is
  // STILL unsynced after the time budget so the caller can attach it inline to
  // the submit request instead of blocking submission on a flaky connection.
  async flushAll(timeoutMs = 3000): Promise<QueuedAnswer[]> {
    await Promise.race([this.drain(), new Promise((resolve) => setTimeout(resolve, timeoutMs))]);
    return this.listPending();
  }

  // Drop any locally-queued (not-yet-synced) write for one question — used
  // when the student explicitly clears their response, so a debounce that's
  // already in flight can't resurrect the value that was just cleared.
  async clearQuestion(questionId: string): Promise<void> {
    if (this.debounceTimers[questionId]) {
      clearTimeout(this.debounceTimers[questionId]);
      delete this.debounceTimers[questionId];
    }
    await del(recordKey(this.attemptId, questionId));
  }

  async clearAll(): Promise<void> {
    this.resetRetry();
    const pending = await this.listPending();
    await Promise.all(pending.map((r) => del(recordKey(this.attemptId, r.questionId))));
    await del(seqKey(this.attemptId));
  }
}

const instances = new Map<string, AttemptAnswerSync>();

export function getAnswerSync(attemptId: string): AttemptAnswerSync {
  let inst = instances.get(attemptId);
  if (!inst) {
    inst = new AttemptAnswerSync(attemptId);
    instances.set(attemptId, inst);
  }
  return inst;
}

export const syncStatusLabel: Record<SyncStatus, string> = {
  saving: "Saving...",
  saved: "Saved",
  offline: "Offline – Answers Stored Locally",
  syncing: "Syncing...",
  synced: "All Changes Synced",
  retrying: "Connection problem – Answers Stored Locally",
};
