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

export interface Paginated<T> {
  items: T[];
  /** How many there are on all pages. */
  total: number;
  page: number;
  pageSize: number;
}

/* ── A student ───────────────────────────────────────────────────────────── */

/** Why an archived student left. */
export type StudentLeftReason = 'inactive' | 'alumni' | 'transferred';

/** `pending` and `rejected` are registrations. The three reasons are archived students. */
export type StudentStatus = 'active' | 'pending' | 'rejected' | StudentLeftReason;

/** `none`: never invited. `expired`: the link ran out unused. `active`: has a password. */
export type StudentAccess = 'none' | 'invited' | 'expired' | 'active';

export type StudentGender = 'female' | 'male' | 'other' | 'undisclosed';

export interface StudentSummary {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  /** The student code, or roll number. */
  empCode: string | null;
  /** As stored. For a screen use `classLabel`; for a class picker `classKey`. */
  classLevel: string | null;
  /** Null when the institute no longer has this class. */
  classKey: string | null;
  classLabel: string | null;
  batch: string | null;
  academicYearId: string | null;
  profileImage: string | null;
  status: StudentStatus;
  access: StudentAccess;
  archivedAt: string | null;
  createdAt: string | null;
}

/** A contact the institute recorded. Not a parent's account. */
export interface GuardianContact {
  name: string;
  relation: string | null;
  phone: string;
  email: string | null;
  /** Exactly one, when there are any. */
  isPrimary: boolean;
}

export interface StudentDetail extends StudentSummary {
  dateOfBirth: string | null;
  gender: StudentGender | null;
  guardians: GuardianContact[];
  /** While `access` is `invited`. */
  inviteExpiresAt: string | null;
  registrationSource: string | null;
  archivedBy: { id: string; name: string } | null;
  updatedAt: string | null;
}

/* ── Requests ────────────────────────────────────────────────────────────── */

export type StudentSort = 'name' | '-createdAt' | 'empCode' | 'classLevel';

/** Without a status or `archived`: everyone enrolled. An unknown filter is refused. */
export interface StudentFilters {
  /** In the name, email, code and phone. At most 80 characters. */
  q?: string;
  classLevel?: string;
  batch?: string;
  status?: StudentStatus;
  academicYearId?: string;
  archived?: 'exclude' | 'include' | 'only';
  sort?: StudentSort;
}

/** GET /students → Paginated<StudentSummary>. `pageSize` is 1 to 100, 25 when left out. */
export interface StudentListQuery extends StudentFilters {
  page?: number;
  pageSize?: number;
}

/** GET /students/export → a file. */
export interface StudentExportQuery extends StudentFilters {
  format?: 'csv' | 'xlsx';
}

/** At most four. Without a main contact the first becomes it. */
export interface GuardianInput {
  name: string;
  phone: string;
  relation?: string | null;
  email?: string | null;
  isPrimary?: boolean;
}

/** PATCH /students/:id → StudentDetail. */
export interface StudentChanges {
  name?: string;
  email?: string;
  empCode?: string;
  classLevel?: string;
  batch?: string | null;
  phone?: string | null;
  dateOfBirth?: string | null;
  gender?: StudentGender | null;
  guardians?: GuardianInput[] | null;
  academicYearId?: string | null;
}

/** POST /students → CreatedStudent. Without `academicYearId` they join the current year. */
export interface NewStudent extends StudentChanges {
  name: string;
  email: string;
  empCode: string;
  classLevel: string;
  access: 'invite' | 'none';
}

/** Shown once: the link is not in any later answer. It may be a path, to be put after the app's own address. */
export interface StudentInvite {
  link: string;
  expiresAt: string;
}

export interface CreatedStudent {
  student: StudentDetail;
  invite?: StudentInvite;
}

/** POST /students/:id/archive → StudentSummary. `inactive` when no reason is given. */
export interface ArchiveStudent {
  reason?: StudentLeftReason;
}

/** POST /students/bulk → BulkStudentsResult. At most 500 ids. */
export type BulkStudents = { ids: string[] } & (
  | { action: 'move'; classLevel?: string; batch?: string | null; academicYearId?: string | null }
  | { action: 'archive'; reason?: StudentLeftReason }
  | { action: 'restore' }
  | { action: 'invite' }
);

export type BulkSkipCode =
  | 'NOT_FOUND'
  | 'CLASS_UNKNOWN'
  | 'BATCH_NOT_IN_CLASS'
  | 'STUDENT_NOT_ENROLLED'
  | 'STUDENT_ARCHIVED'
  | 'STUDENT_NOT_ARCHIVED'
  | 'ALREADY_ACTIVE';

export interface BulkStudentsResult {
  updated: number;
  skipped: { id: string; code: BulkSkipCode }[];
  /** For `invite`. */
  invites?: ({ id: string; name: string } & StudentInvite)[];
}

/* ── Academic years ──────────────────────────────────────────────────────── */

export type AcademicYearStatus = 'planned' | 'active' | 'closed';

/** GET /academic-years → { items: AcademicYear[] }, newest first. */
export interface AcademicYear {
  id: string;
  /** Short and unique, like `2026-27`. */
  key: string;
  label: string;
  startDate: string;
  endDate: string;
  status: AcademicYearStatus;
  /** One at most. Changed with POST /academic-years/:id/make-current. */
  isCurrent: boolean;
}

/** PATCH /academic-years/:id → AcademicYear. */
export type AcademicYearChanges = Partial<Omit<AcademicYear, 'id' | 'isCurrent'>>;

/** POST /academic-years → AcademicYear. */
export type NewAcademicYear = AcademicYearChanges & Pick<AcademicYear, 'key' | 'startDate' | 'endDate'>;

/* ── Refusals ────────────────────────────────────────────────────────────── */

export type StudentErrorCode =
  | 'INVALID_FIELDS'
  | 'INVALID_FILTER'
  | 'TENANT_FIELD_REJECTED'
  | 'STUDENT_NOT_FOUND'
  | 'CLASS_UNKNOWN'
  | 'BATCH_NOT_IN_CLASS'
  | 'EMAIL_UNAVAILABLE'
  | 'CODE_TAKEN'
  | 'STUDENT_NOT_ENROLLED'
  | 'STUDENT_NOT_ARCHIVED'
  | 'STUDENT_HAS_RECORDS'
  | 'EXPORT_TOO_LARGE'
  | 'ACADEMIC_YEAR_NOT_FOUND'
  | 'ACADEMIC_YEAR_EXISTS'
  | 'ACADEMIC_YEAR_CURRENT'
  /** 402, with `limit`, `current` and `requested`. */
  | 'PLAN_LIMIT_REACHED'
  /** 503: nothing was written, try again. */
  | 'USAGE_CHECK_BUSY'
  /** 429. */
  | 'TOO_MANY_CONFLICTS'
  | 'TOO_MANY_EXPORTS'
  | 'SERVER_ERROR';

/** `message` is written for the person using the screen. */
export interface StudentErrorBody {
  code: StudentErrorCode;
  message: string;
  /** What is wrong with which input. */
  fields?: Record<string, string>;
  /** For STUDENT_HAS_RECORDS: how much of what. */
  records?: Record<string, number>;
  /** For PLAN_LIMIT_REACHED. */
  limit?: number;
  current?: number;
  requested?: number;
}

/* ── Imports ─────────────────────────────────────────────────────────────── */

/**
 * NOT SERVED YET. `/students/imports` is the next wave; these are its shapes as
 * designed, and may still change with it. Build nothing on them before then.
 */
export type ImportStatus =
  | 'validating'
  | 'ready'
  | 'applying'
  | 'completed'
  | 'failed'
  | 'interrupted'
  | 'cancelled'
  | 'rolling_back'
  | 'rolled_back';

export interface ImportCounts {
  total: number;
  valid: number;
  warnings: number;
  errors: number;
  toCreate: number;
  toUpdate: number;
  toSkip: number;
  created: number;
  updated: number;
  failed: number;
}

export interface ImportSummary {
  id: string;
  fileName: string;
  fileSize: number;
  format: 'csv' | 'xlsx';
  status: ImportStatus;
  /** Column in the file → field of the student. */
  mapping: Record<string, string>;
  options: {
    onDuplicate: 'skip' | 'update';
    sendInvites: boolean;
    academicYearId: string | null;
    defaultClass: string | null;
    defaultBatch: string | null;
  };
  counts: ImportCounts;
  createdBy: { id: string; name: string } | null;
  createdAt: string;
  finishedAt: string | null;
  rollbackUntil: string | null;
}

export interface ImportRow {
  /** As numbered in the file. */
  row: number;
  outcome: 'create' | 'update' | 'skip' | 'error';
  values: Record<string, string>;
  issues: { field: string; severity: 'error' | 'warning'; code: string; message: string }[];
}
