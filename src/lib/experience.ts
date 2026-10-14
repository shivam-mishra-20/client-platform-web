/**
 * Which screens an account gets — one definition for every router, guard and
 * menu. Pure (no React, no storage), so the whole routing table is testable.
 *
 * ── Two experiences ─────────────────────────────────────────────────────────
 *   legacy    the original screens, unchanged: the admin panel with its tabs,
 *             the top navigation, the teacher and student dashboards.
 *   console   an organization's own application. Its administrators work ONLY
 *             in App Management; nothing of the old platform-style admin panel
 *             (EPUB automation, QuestMl ingest, Firebase sync, the "manage
 *             platform entities" dashboard) is reachable from it. Teachers,
 *             students and parents keep their dashboards inside a branded shell.
 */

import type { AccountSource } from './session';

export const APP_MANAGEMENT = '/dashboard/admin/app-management';

/** Where an account lands after signing in. */
export function homeForSource(role: string | undefined | null, source: AccountSource | null): string {
  if (source === 'console') {
    if (role === 'admin') return APP_MANAGEMENT;
    if (role === 'teacher') return '/dashboard/teacher';
    if (role === 'parent') return '/dashboard/parent';
    return '/dashboard/student';
  }
  // The legacy experience, exactly as before.
  if (role === 'admin') return '/dashboard/admin';
  if (role === 'teacher') return '/dashboard/teacher';
  if (role === 'parent') return '/dashboard/parent';
  return '/dashboard/student';
}

/**
 * Screens shown to someone who is not signed in. They carry their own chrome
 * (header, footer), so the signed-in navigation never renders on them.
 */
const PUBLIC_EXACT = new Set(['/', '/login', '/register', '/accept-invite', '/reset-password', '/account-unavailable']);

export function isPublicPath(pathname: string | null | undefined): boolean {
  const path = (pathname || '/').split('?')[0].replace(/\/+$/, '') || '/';
  return PUBLIC_EXACT.has(path) || path.startsWith('/login/');
}

/**
 * The old admin panel's tabs, and where each lives for an organization
 * administrator. A tab absent here is a platform or legacy-only tool (EPUB
 * automation, QuestMl ingest, the platform dashboard) and lands on App
 * Management's overview instead.
 */
const ADMIN_TAB_TO_APP: Record<string, string> = {
  users: 'users',
  exams: 'exams',
  questions: 'question-bank',
  'create-paper': 'create-paper',
  papers: 'papers',
  'smart-import': 'smart-import',
  'eod-reports': 'eod',
  analytics: 'analytics',
  guidance: 'ai-guidance',
  'public-tests': 'public-tests',
};

/**
 * Where an organization administrator goes when a link — a bookmark, or one of
 * the many components that still link to the old admin panel — points outside
 * App Management. Every old destination maps to its App Management equivalent,
 * so none of those components needs to know which experience it is in.
 */
export function consoleAdminPath(pathname: string, search?: URLSearchParams | null): string {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === APP_MANAGEMENT || path.startsWith(`${APP_MANAGEMENT}/`)) {
    const query = search?.toString();
    return query ? `${path}?${query}` : path;
  }
  const exam = path.match(/^\/dashboard\/admin\/exams\/([^/]+)\/build$/);
  if (exam) return `${APP_MANAGEMENT}/exams/${exam[1]}/build`;
  const publicTest = path.match(/^\/dashboard\/admin\/public-tests\/([^/]+)\/build$/);
  if (publicTest) return `${APP_MANAGEMENT}/public-tests/${publicTest[1]}/build`;
  if (path === '/dashboard/admin') {
    const tab = search?.get('tab') ?? '';
    const destination = ADMIN_TAB_TO_APP[tab];
    return destination ? `${APP_MANAGEMENT}/${destination}` : APP_MANAGEMENT;
  }
  // /dashboard/admin/automation, /questml, /attendance (biometric, legacy-only)
  // and anything else under the old panel.
  return APP_MANAGEMENT;
}

export interface MenuItem {
  href: string;
  label: string;
  icon: string;
}

/**
 * The signed-in navigation for each role. The legacy top bar and the
 * organization shell both read this, so a tab added for one exists for both.
 */
export function roleMenu(role: string | null | undefined, authed: boolean): MenuItem[] {
  if (!authed || !role) return [{ href: '/', label: 'Home', icon: 'home' }];
  if (role === 'admin') {
    return [
      { href: '/dashboard/admin', label: 'Dashboard', icon: 'dashboard' },
      { href: '/dashboard/admin?tab=users', label: 'Users', icon: 'users' },
      { href: '/dashboard/admin?tab=exams', label: 'Exams', icon: 'document-text' },
      { href: '/dashboard/admin?tab=questions', label: 'Questions', icon: 'question' },
      { href: '/dashboard/admin?tab=create-paper', label: 'Create paper', icon: 'question' },
      { href: '/dashboard/admin?tab=papers', label: 'Question Papers', icon: 'document-text' },
      { href: '/dashboard/admin?tab=smart-import', label: 'Smart Import', icon: 'sparkles' },
    ];
  }
  if (role === 'teacher') {
    return [
      { href: '/dashboard/teacher', label: 'Home', icon: 'dashboard' },
      { href: '/dashboard/teacher?tab=create-paper', label: 'Create paper', icon: 'question' },
      { href: '/dashboard/teacher?tab=exams', label: 'Exams', icon: 'document-text' },
      { href: '/dashboard/teacher?tab=bank', label: 'Question Bank', icon: 'question' },
      { href: '/dashboard/teacher?tab=ai', label: 'Add Questions', icon: 'sparkles' },
      { href: '/dashboard/teacher?tab=papers', label: 'Question Papers', icon: 'document-text' },
      { href: '/dashboard/teacher?tab=import', label: 'Smart Import', icon: 'upload' },
      { href: '/dashboard/teacher/reviews', label: 'Reviews', icon: 'clipboard' },
    ];
  }
  if (role === 'parent') {
    return [{ href: '/dashboard/parent', label: 'My children', icon: 'users' }];
  }
  return [
    { href: '/dashboard/student?tab=exams', label: 'Exams', icon: 'document-text' },
    { href: '/dashboard/student?tab=progress', label: 'Progress', icon: 'chart-bar' },
    { href: '/dashboard/student?tab=results', label: 'Results', icon: 'clipboard' },
    { href: '/dashboard/student/schedule', label: 'Timetable', icon: 'calendar' },
    { href: '/dashboard/student/attendance', label: 'Attendance', icon: 'check-circle' },
  ];
}

/** Why an account that signed in cannot use this application, for the explanation screen. */
export type UnavailableReason = 'learner' | 'unattached' | 'closing';

/** Map a server refusal code to the explanation an account should see, or null. */
export function unavailableReasonFor(code: string | null | undefined): UnavailableReason | null {
  if (code === 'LEARNER_SCOPE') return 'learner';
  if (code === 'TENANT_REQUIRED') return 'unattached';
  if (code === 'ORG_DELETING' || code === 'ORG_NOT_FOUND') return 'closing';
  return null;
}
