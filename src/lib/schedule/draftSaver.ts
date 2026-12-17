/**
 * Keeps the rows on screen and the draft on the server the same.
 *
 * Saves run one after the other, because each names the draft it was made from
 * (`updatedAt`): that is how the server refuses to let two people overwrite
 * each other unseen. Edits the server does not have yet are also kept in the
 * browser, and only those: closing the tab loses nothing, and the server's copy
 * is what another admin or another device goes on with.
 */
import { dayPath, type DaySource, type DraftReview, type SendRequest } from "./scheduleDays";

/** The draft as the server has it. */
export interface ServerDraft<Row> {
  dateKey: string;
  updatedAt: string;
  rows: Row[];
  source: DaySource;
  review: DraftReview;
}

/** What is on screen. */
export interface DraftEdit<Row> {
  dateKey: string;
  rows: Row[];
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const keyOf = (dateKey: string) => `schedule_draft_edits:${dateKey}`;

/**
 * Edits of this draft that were never sent. "stale": they were made to a draft
 * that has been changed since, and cannot be put on top of the new one.
 */
export function unsentEdits<Row>(
  draft: { dateKey: string; updatedAt: string },
  store: Store,
): { rows: Row[] } | "stale" | null {
  const raw = store.getItem(keyOf(draft.dateKey));
  if (!raw) return null;
  try {
    const kept = JSON.parse(raw) as { updatedAt?: string; rows?: Row[] };
    if (kept.updatedAt === draft.updatedAt && Array.isArray(kept.rows)) return { rows: kept.rows };
  } catch {
    // Not something this screen wrote.
  }
  store.removeItem(keyOf(draft.dateKey));
  return "stale";
}

export class DraftSaver<Row, Issue> {
  private queue: Promise<unknown> = Promise.resolve();
  private latest: DraftEdit<Row>;

  constructor(
    private held: ServerDraft<Row>,
    private readonly send: SendRequest,
    private readonly store: Store,
  ) {
    this.latest = held;
  }

  /** Which draft this is: publishing names it, so that nothing newer is published by mistake. */
  get updatedAt(): string {
    return this.held.updatedAt;
  }

  get dateKey(): string {
    return this.held.dateKey;
  }

  isSaved(edit: DraftEdit<Row>): boolean {
    return edit.rows === this.held.rows && edit.dateKey === this.held.dateKey;
  }

  /** Keep an edit in the browser until it has been saved. */
  keep(edit: DraftEdit<Row>): void {
    if (this.isSaved(edit)) return;
    try {
      this.store.setItem(keyOf(this.held.dateKey), JSON.stringify({ updatedAt: this.held.updatedAt, rows: edit.rows }));
    } catch {
      // The browser's storage is full. The save itself goes on.
    }
  }

  /** Forget what was kept: it is saved, or the draft it belongs to is gone. */
  forget(): void {
    this.store.removeItem(keyOf(this.held.dateKey));
  }

  /**
   * Save what is on screen. Resolves with what is open on it, or null when the
   * server already had it. A newer edit that arrives while this one waits its
   * turn is saved in its place.
   */
  save(edit: DraftEdit<Row>): Promise<Issue[] | null> {
    this.latest = edit;
    const run = this.queue.then(() => this.write());
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async write(): Promise<Issue[] | null> {
    const edit = this.latest;
    if (this.isSaved(edit)) return null;
    const { held } = this;
    const moved = edit.dateKey !== held.dateKey;
    const answer = (await this.send(dayPath(edit.dateKey, "/draft"), {
      method: "PUT",
      body: JSON.stringify({
        rows: edit.rows,
        // Another date: that it has no draft of its own is part of the request.
        ...(moved
          ? { baseUpdatedAt: null, source: held.source, review: held.review }
          : { baseUpdatedAt: held.updatedAt }),
      }),
    })) as { updatedAt: string; issues?: Issue[] };

    this.forget();
    this.held = { ...held, ...edit, updatedAt: answer.updatedAt };
    if (moved) {
      // Only if it is still the draft that was moved; the new one is saved either way.
      await this.send(dayPath(held.dateKey, `/draft?updatedAt=${encodeURIComponent(held.updatedAt)}`), {
        method: "DELETE",
      }).catch(() => undefined);
    }
    // Edited again meanwhile: those edits are now edits of this draft.
    this.keep(this.latest);
    return answer.issues ?? [];
  }
}
