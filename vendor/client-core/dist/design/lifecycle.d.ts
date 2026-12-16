/**
 * The life of an organization's design choice, from the gallery to its app.
 *
 * ── Five separate stages, on purpose ────────────────────────────────────────
 *   select     an administrator picks a template in the gallery → a DRAFT
 *   preview    they look at it on every screen (no state change at all)
 *   submit     they send the draft to the platform → SUBMITTED
 *   approve    a platform administrator accepts it → APPROVED
 *   activate   a platform administrator turns it on → ACTIVE, and only now
 *              does the organization's app change
 *
 * Nothing in the gallery can reach `active`. Selecting writes a draft;
 * submitting needs the organization; approving and activating need the
 * platform. `isLive` is the single question a device asks, and it is true for
 * exactly one stage.
 *
 * Approval and activation are separate because they answer different
 * questions: "is this design acceptable" and "is now the moment to change
 * every student's app". An approved design can wait for the start of a term.
 *
 * ── Pure ────────────────────────────────────────────────────────────────────
 * The server will own these records; this module is the rule set it and the
 * clients share. Timestamps are passed in, never read from a clock here.
 */
import type { DesignSelection } from './validate';
export declare const DESIGN_STAGES: readonly ["draft", "submitted", "changes-requested", "approved", "rejected", "active", "superseded"];
export type DesignStage = (typeof DESIGN_STAGES)[number];
export type DesignActor = 'org-admin' | 'platform-admin' | 'system';
export declare const DESIGN_ACTIONS: readonly ["save", "submit", "withdraw", "request-changes", "approve", "reject", "activate", "supersede"];
export type DesignAction = (typeof DESIGN_ACTIONS)[number];
/** Who may take each action, from which stages, to which stage. */
export declare const TRANSITIONS: Record<DesignAction, {
    actor: DesignActor;
    from: DesignStage[];
    to: DesignStage;
}>;
export interface DesignHistoryEntry {
    action: DesignAction;
    from: DesignStage;
    to: DesignStage;
    actor: DesignActor;
    at: string;
    note?: string;
}
export interface DesignRecord {
    stage: DesignStage;
    /** Increments on every saved change to the selection. */
    revision: number;
    selection: DesignSelection;
    history: DesignHistoryEntry[];
}
export type TransitionResult = {
    ok: true;
    record: DesignRecord;
} | {
    ok: false;
    reason: string;
};
/** A new draft from a gallery selection. Never anything but a draft. */
export declare function startDraft(selection: DesignSelection, at: string): DesignRecord;
/**
 * Apply an action. Refuses — with a sentence — anything the table does not
 * allow, including the right action by the wrong actor.
 */
export declare function transition(record: DesignRecord, action: DesignAction, actor: DesignActor, at: string, change?: {
    selection?: DesignSelection;
    note?: string;
}): TransitionResult;
/** The ONE question a device asks of a record: does this change my app? */
export declare function isLive(record: DesignRecord | null | undefined): boolean;
/** The actions available to an actor right now — what a screen offers. */
export declare function availableActions(record: DesignRecord, actor: DesignActor): DesignAction[];
/** Plain-language status for an administrator. */
export declare const STAGE_COPY: Record<DesignStage, {
    label: string;
    detail: string;
}>;
//# sourceMappingURL=lifecycle.d.ts.map