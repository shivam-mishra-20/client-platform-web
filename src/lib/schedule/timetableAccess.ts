/**
 * Who may add, change and delete classes: the same two permissions the API
 * requires for create, edit, delete, Clear Day, importing and publishing
 * (central-be scheduleRoutes `requireTimetableEditor`). Teachers hold
 * schedule.manage but not classes.manage, so they read the timetable and
 * nothing more.
 *
 * Visibility only. When the permissions are not known yet (no organization
 * context), the controls are shown and the server decides, as everywhere else
 * in this client (lib/tenant/access.ts: UNKNOWN resolves to ALLOWED).
 */

import { permissionsDecision, permits } from "../tenant/access";

export const TIMETABLE_EDIT_PERMISSIONS = ["schedule.manage", "classes.manage"];

export function canEditTimetable(permissions: string[] | null | undefined): boolean {
  return permits(permissionsDecision(permissions, TIMETABLE_EDIT_PERMISSIONS));
}
