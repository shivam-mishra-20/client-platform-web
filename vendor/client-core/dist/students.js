"use strict";
/**
 * The student API: `/students` and `/academic-years`, as central-be answers them
 * (`src/routes/api/studentRoutes.ts`, `src/core/students/`). Types only: every
 * rule, and every label in an export, stays on the server.
 *
 * Moments are ISO strings. Days (a birthday, the first day of a year) are
 * `YYYY-MM-DD` and have no time zone: show them as written, do not parse them
 * into a local date.
 *
 * In an answer a value that is missing is `null`. In a change, a field that is
 * left out stays as it is, and `null` clears it.
 */
Object.defineProperty(exports, "__esModule", { value: true });
//# sourceMappingURL=students.js.map