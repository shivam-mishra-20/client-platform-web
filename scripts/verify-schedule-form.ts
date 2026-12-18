/**
 * The admin schedule page's request body, time slots and edit controls
 * (schedule-import phase 2), what the daily sheet added to them (phase 3),
 * importing that sheet (phase 4), the day's draft and versions (phase 5), and
 * the published day as people read it (phase 6).
 *
 *   - Picked students are sent as `students` (the API's field). They used to
 *     go as `selectedStudents`, which the API dropped.
 *   - Time slots come from GET /schedule/timeslots for every view; the page
 *     keeps no copy of the defaults.
 *   - Add / edit / delete need schedule.manage AND classes.manage, as on the
 *     API; a teacher's permissions (schedule.manage only) do not show them.
 *   - Class 7 is not forced to have no batches.
 *   - A class can have no room, several teachers and a note; a short name is
 *     shown as it will be saved; the import review asks about a missing room
 *     without refusing it.
 *   - An .xlsx is imported as a sheet, an image as a photo; the rows of one
 *     printed label are settled together; a name the admin settles can be
 *     remembered, and then answers for the other rows that print it.
 *   - Edits are saved to the draft on the server one after the other, each
 *     naming the draft it was made from; the browser keeps only what is not
 *     saved yet, and never puts it on top of somebody else's change.
 *
 *   npm run verify:schedule-form
 */

import fs from "fs";
import path from "path";
import { schedulePayload, type ScheduleFormState } from "../src/lib/schedule/schedulePayload";
import { extraSlots, readTimeSlots, timeSlotsPath } from "../src/lib/schedule/timeSlots";
import { canEditTimetable } from "../src/lib/schedule/timetableAccess";
import { readAliases, withAlias } from "../src/lib/schedule/aliases";
import { coTeachersWithout, teacherNames, teachersLabel } from "../src/lib/schedule/teachers";
import {
  chooseClass,
  chooseRoom,
  chooseTeachers,
  missingRoomLabel,
  nameTeacher,
  settleUnreadText,
  unknownTeachers,
  withDefaultSubject,
  type ReviewRow,
} from "../src/lib/schedule/importReview";
import {
  answerEverywhere,
  offerStands,
  printedMainTeacher,
  printedRoom,
  rowsStillAsking,
  saveName,
  withOffer,
  type NamedRow,
  type NameOffer,
} from "../src/lib/schedule/rememberName";
import { cellRef, groupKeyOf, groupTitleOf, importFile, sheetFound, tabQuestion } from "../src/lib/schedule/sheetImport";
import { parseRooms, roomName } from "../src/lib/schedule/rooms";
import { DraftSaver, unsentEdits, type ServerDraft } from "../src/lib/schedule/draftSaver";
import {
  allConfirmed,
  canRestore,
  changeLabel,
  clearDayQuestion,
  confirmationsOf,
  confirmQuestion,
  draftLabel,
  isScheduleDate,
  momentLabel,
  previewSentence,
  publishedLabel,
  publishedSentence,
  readDayStatus,
  unpublishedSentence,
  unpublishQuestion,
  versionDetail,
  versionLabel,
  type DayPreview,
  type DayStatus,
  type DayVersion,
} from "../src/lib/schedule/scheduleDays";
import { buildOccupancyGrid, type OccupancySession } from "../src/lib/schedule/roomOccupancy";
import { audienceLabel, daySourceLabel, readDay, roomLabelOf, updatedLabel, type DayClass, type DayInfo } from "../src/lib/schedule/dayView";

/** A browser store, and an API that answers with a new `updatedAt` each time. */
function draftDesk() {
  const kept = new Map<string, string>();
  const store = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
  const sent: { method?: string; path: string; body: Record<string, unknown> }[] = [];
  const answers: (Error | (() => void))[] = [];
  let revision = 1;
  const send = async (path: string, options?: { method?: string; body?: string }) => {
    sent.push({ method: options?.method, path, body: JSON.parse(options?.body ?? "{}") });
    const next = answers.shift();
    if (next instanceof Error) throw next;
    next?.();
    return { updatedAt: `t${++revision}`, issues: [`open ${revision}`] };
  };
  const first: ServerDraft<string> = { dateKey: "2026-12-16", updatedAt: "t1", rows: ["a"], source: { type: "photo" }, review: { imageUrl: "x" } };
  return { kept, store, sent, answers, first, saver: new DraftSaver<string, string>(first, send, store) };
}

async function drafts() {
  const D = "2026-12-16";
  let desk = draftDesk();
  check("rows as the server has them are not sent", [await desk.saver.save({ dateKey: D, rows: desk.first.rows }), desk.sent.length], [null, 0]);

  const edited = ["a", "b"];
  desk.saver.keep({ dateKey: D, rows: edited });
  check("an edit is kept in the browser until it is saved", unsentEdits(desk.first, desk.store), { rows: ["a", "b"] });
  check("then saved, naming the draft it was made from", [await desk.saver.save({ dateKey: D, rows: edited }), desk.sent[0]], [
    ["open 2"],
    { method: "PUT", path: `/schedule/days/${D}/draft`, body: { rows: ["a", "b"], baseUpdatedAt: "t1" } },
  ]);
  check("and no longer kept", [desk.kept.size, desk.saver.updatedAt], [0, "t2"]);

  desk = draftDesk();
  const second = ["a", "c"];
  const third = ["a", "c", "d"];
  // The second edit arrives while the first is on its way.
  desk.answers.push(() => {
    desk.saver.keep({ dateKey: D, rows: third });
    void desk.saver.save({ dateKey: D, rows: third });
  });
  await desk.saver.save({ dateKey: D, rows: second });
  await desk.saver.save({ dateKey: D, rows: third });
  check("two saves run one after the other, the second on top of the first", desk.sent.map((s) => [s.body.rows, s.body.baseUpdatedAt]), [
    [second, "t1"],
    [third, "t2"],
  ]);
  check("nothing is left in the browser", desk.kept.size, 0);

  desk = draftDesk();
  desk.answers.push(new Error("offline"));
  desk.saver.keep({ dateKey: D, rows: second });
  check("a save that fails says so", await desk.saver.save({ dateKey: D, rows: second }).catch((e) => e.message), "offline");
  check("keeps the edit", unsentEdits(desk.first, desk.store), { rows: second });
  await desk.saver.save({ dateKey: D, rows: second });
  check("and can be sent again from the same draft", desk.sent[1].body.baseUpdatedAt, "t1");

  desk.saver.keep({ dateKey: D, rows: third });
  check("an edit of a draft that was changed since is not put on top of it", [unsentEdits({ dateKey: D, updatedAt: "t9" }, desk.store), desk.kept.size], ["stale", 0]);

  desk = draftDesk();
  await desk.saver.save({ dateKey: "2026-12-17", rows: desk.first.rows });
  check("another date: the draft moves there, unless that date has one", desk.sent, [
    { method: "PUT", path: "/schedule/days/2026-12-17/draft", body: { rows: ["a"], baseUpdatedAt: null, source: { type: "photo" }, review: { imageUrl: "x" } } },
    { method: "DELETE", path: `/schedule/days/${D}/draft?updatedAt=t1`, body: {} },
  ]);
  check("and is that date's from then on", desk.saver.dateKey, "2026-12-17");

  const status = day();
  check("the status of one date", [await readDayStatus(D, async () => [status]), await readDayStatus(D, async () => [])], [status, null]);
}

let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    failures += 1;
    console.log(`  ✗ ${name}\n      expected ${e}\n      actual   ${a}`);
  } else {
    console.log(`  ✓ ${name}`);
  }
}

const form: ScheduleFormState = {
  title: "",
  scheduleType: "custom",
  type: "class",
  dayOfWeek: 3,
  startTimeSlot: "15:30",
  endTimeSlot: "16:00",
  date: "2026-12-16",
  subject: "Physics",
  classLevel: "7",
  batch: "",
  batches: [],
  roomNumber: 4,
  teacherId: "t1",
  coTeachers: [],
  notes: "",
  selectedStudents: ["s1", " s2 ", "s1", ""],
};

console.log("\nRequest body");
const body = schedulePayload(form, { batches: ["7th Dr.amin", "7th Bright day"] });
check("picked students go as `students`, once each, trimmed", body.students, ["s1", "s2"]);
check("no `selectedStudents` field is sent", "selectedStudents" in body, false);
check("batches as given; the first is also `batch`", [body.batch, body.batches], ["7th Dr.amin", ["7th Dr.amin", "7th Bright day"]]);
check("a dated class names its IST day as `dateKey`", body.dateKey, "2026-12-16");
check("the typed end time is kept without a slot end", body.endTimeSlot, "16:00");
check("the other fields pass through", [body.subject, body.classLevel, body.roomNumber, body.teacherId], ["Physics", "7", 4, "t1"]);
const weekly = schedulePayload({ ...form, scheduleType: "regular", date: "", selectedStudents: [] }, { batches: [], endTimeSlot: "16:30" });
check("a weekly class: no dateKey, the slot's own end, an empty students list", [weekly.dateKey, weekly.endTimeSlot, weekly.students, weekly.batch], [undefined, "16:30", [], ""]);
const noRoom = schedulePayload(
  { ...form, roomNumber: null, notes: "  Extra Class ", coTeachers: [{ teacherId: "t1" }, { teacherId: "t2", teacherName: "Soniya Arora" }, { teacherId: "t2" }] },
  { batches: [] },
);
check("no room is sent as null, so an edit can take a room away", [noRoom.roomNumber, "roomNumber" in JSON.parse(JSON.stringify(noRoom))], [null, true]);
check("the note is sent on its own, trimmed", [noRoom.notes, noRoom.subject], ["Extra Class", "Physics"]);
check("the other teachers: once each, never the main one", noRoom.coTeachers, [{ teacherId: "t2", teacherName: "Soniya Arora" }]);
check("an emptied list and note are sent too, to clear the old ones", [body.coTeachers, body.notes], [[], ""]);

console.log("\nTeachers of a class");
const pair = { teacherName: "Kamal Joshi", coTeachers: [{ teacherId: "t2", teacherName: "Soniya Arora" }, { teacherName: " " }, { teacherName: "Kamal Joshi" }] };
check("everyone, the main teacher first, each name once", teacherNames(pair), ["Kamal Joshi", "Soniya Arora"]);
check("nobody", [teachersLabel({}), teachersLabel({ teacherName: "", coTeachers: null })], ["", ""]);
check("people without an account are kept by name", coTeachersWithout([{ teacherName: "Zoya" }, { teacherName: "zoya " }, {}], "t1"), [{ teacherName: "Zoya" }]);

console.log("\nShort names");
check("shown as they are saved", withAlias([], "  10th adv(GSEB) "), { aliases: ["10th adv gseb"] });
check("added at the end", withAlias(["p2"], "Staff room-P"), { aliases: ["p2", "staff room p"] });
check("the same name twice", withAlias(["10th adv gseb"], "10TH  ADV (GSEB)").error, '"10th adv gseb" is already in the list.');
check("nothing to save", Boolean(withAlias([], " -/ ").error), true);
check("too long", Boolean(withAlias([], "x".repeat(61)).error), true);
check("Gujarati keeps its letters", withAlias([], "ધોરણ ૧૦").aliases, ["ધોરણ ૧૦"]);
check("a row without the field has none", [readAliases(undefined), readAliases(["bio", "", 4])], [[], ["bio"]]);

console.log("\nImport review");
const row: ReviewRow = {
  roomNumber: null,
  roomText: "P2",
  teacherId: "",
  teacherName: "Kamal",
  coTeachers: [{ teacherId: "", teacherName: "Soniya" }],
  needsReview: true,
  uncertainFields: ["teacherName", "roomNumber"],
};
check("a room that is not on the list is named", missingRoomLabel(row), "“P2” not listed");
check("no room at all", missingRoomLabel({}), "No room");
const settled = { ...row, ...chooseRoom(row, null) };
check('choosing "No room" settles it', [settled.roomNumber, settled.roomText, settled.uncertainFields, settled.needsReview], [null, undefined, ["teacherName"], true]);
const half = { ...settled, ...chooseTeachers(settled, { teacherId: "t1", teacherName: "Kamal Joshi" }) };
check("a row naming one unknown teacher stays flagged", half.uncertainFields, ["teacherName"]);
const whole = { ...half, ...chooseTeachers(half, { coTeachers: [{ teacherId: "t2", teacherName: "Soniya Arora" }] }) };
check("until everyone is known", [whole.uncertainFields, whole.needsReview, teachersLabel(whole)], [[], false, "Kamal Joshi, Soniya Arora"]);
check("a co-teacher made the main teacher is not listed twice", chooseTeachers(whole, { teacherId: "t2", teacherName: "Soniya Arora" }).coTeachers, []);

console.log("\nImporting the Excel sheet");
const MB = 1024 * 1024;
check(
  "an .xlsx is a sheet, an image a photo, whatever the browser calls them",
  [importFile({ name: "Day.XLSX", type: "", size: 1 }).kind, importFile({ name: "day.JPG", size: 1 }).kind, importFile({ name: "", type: "image/png", size: 1 }).kind],
  ["excel", "photo", "photo"],
);
check(
  "each has its own size limit",
  [importFile({ name: "a.xlsx", size: 11 * MB }), importFile({ name: "a.png", size: 11 * MB }), importFile({ name: "a.png", size: 21 * MB })].map((f) => Boolean(f.error)),
  [true, false, true],
);
check("an older .xls is told how to become an .xlsx", /save it as/.test(importFile({ name: "a.xls", size: 1 }).error ?? ""), true);
check("anything else is refused", Boolean(importFile({ name: "a.pdf", type: "application/pdf", size: 1 }).error), true);
check("a row's cell, from a tab whose name has a !", [cellRef("16-12-2026!C7:D7"), cellRef("Final!!B2"), cellRef(undefined)], ["C7:D7", "B2", ""]);
check(
  "the tab question names the day",
  (["no-match", "several-match", "mixed-dates"] as const).map((why) => tabQuestion(why, "2026-12-16").includes("16 Dec 2026")),
  [true, true, true],
);
check("what was read, in words", sheetFound({ entries: 1, rowLabels: 2, timeColumns: 5, offCells: 0 }), "1 class read from 2 batch rows and 5 time slots.");
const onSheet = (over: Partial<NamedRow>): NamedRow => ({
  tempId: "excel-0",
  classLevel: "9",
  batch: "",
  batches: [],
  sourceCell: "T!C5",
  source: { rowLabel: "9th Nayan" },
  roomNumber: null,
  teacherId: "",
  teacherName: "",
  coTeachers: [],
  subject: "",
  note: "",
  needsReview: false,
  uncertainFields: [],
  ...over,
});
const other = onSheet({ source: { rowLabel: "9th ABC" } });
check("two unknown labels of one class are two questions", groupKeyOf(onSheet({})) === groupKeyOf(other), false);
check("and a label keeps its rows together once it has a batch", groupKeyOf(onSheet({ batches: ["Sanyam"] })) === groupKeyOf(onSheet({})), true);
check("a line without a label is its own question", [groupTitleOf(onSheet({ source: { rowLabel: "" } })), groupKeyOf(onSheet({ source: { rowLabel: "" } }))], ["No batch written (row 5)", "label|line 5"]);
check("a photo's rows are grouped by class and batch, as before", [groupKeyOf({ classLevel: "9", batches: ["A", "B"] }), groupTitleOf({ classLevel: "9", batch: "A" })], ["9|A+B", "Class 9 A"]);

const defaults = { t1: { subject: "Maths", subjectId: "m" } };
const pairRow = onSheet({ teacherName: "Zoya ma'am", coTeachers: [{ teacherId: "", teacherName: "Kamal sir" }] });
check("everyone the list does not know is asked about", unknownTeachers(pairRow), ["Zoya ma'am", "Kamal sir"]);
const named = { ...pairRow, ...nameTeacher(pairRow, "KAMAL  sir", { id: "t1", name: "Kamal Joshi" }) };
check("naming the second leaves the first where they were", [named.teacherName, named.coTeachers], ["Zoya ma'am", [{ teacherId: "t1", teacherName: "Kamal Joshi" }]]);
check("a name that is nobody is taken off, and the next teacher leads", [nameTeacher(named, "Zoya ma'am", null).teacherId, nameTeacher(named, "Zoya ma'am", null).coTeachers], ["t1", []]);
check("a class with no subject takes its teacher's", withDefaultSubject(onSheet({ teacherId: "t1" }), defaults).subjectId, "m");
check("a written subject is never replaced", withDefaultSubject(onSheet({ teacherId: "t1", subject: "Physics" }), defaults).subject, "Physics");
const unread = onSheet({ unparsedText: "Parents meeting", note: "Hall" });
check(
  "unread text becomes the note, the subject, or nothing",
  [settleUnreadText(unread, "note").note, settleUnreadText(unread, "subject").subject, "note" in settleUnreadText(unread, "nothing")],
  ["Hall Parents meeting", "Parents meeting", false],
);
const reclassed = chooseClass(onSheet({ batch: "Sanyam", batches: ["Sanyam"] }), "10", ["JEE"]);
check("another class asks for the batch again, from its own", [reclassed.batches, reclassed.availableBatches, reclassed.batchStatus], [[], ["JEE"], "unknown-batch"]);

console.log("\n“Remember this”");
const zoya: NameOffer = { kind: "teacher", printed: "Zoya ma'am", targetId: "t1", targetName: "Ayesha Khan", tempId: "excel-0" };
const p9: NameOffer = { kind: "room", printed: "P9", targetId: "5", targetName: "Room 5", tempId: "excel-0" };
check("the last answer for a name is the one offered", withOffer([zoya, p9], { ...zoya, printed: "zoya Ma'am", targetId: "t2" }).map((o) => o.targetId), ["5", "t2"]);
const answered = onSheet({ teacherId: "t1", teacherName: "Ayesha Khan", roomNumber: 5 });
check("an offer stands while its row says so", [offerStands(zoya, [answered]), offerStands(p9, [answered])], [true, true]);
check("and goes when the row is changed or removed", [offerStands(zoya, [{ ...answered, teacherId: "t2" }]), offerStands(p9, [])], [false, false]);
check("a wrong pick that is corrected still knows the printed name", [printedMainTeacher(answered, [zoya]), printedRoom(answered, [p9])], ["Zoya ma'am", "P9"]);
check("a row that had no unknown name offers nothing", [printedMainTeacher(answered, []), printedRoom(answered, [])], ["", ""]);
const waiting = [answered, onSheet({ tempId: "excel-1", teacherName: "ZOYA ma'am", roomText: "p9" }), onSheet({ tempId: "excel-2", roomText: "P8" })];
check("the rows still asking about a name are counted", [rowsStillAsking(waiting, zoya), rowsStillAsking(waiting, p9)], [1, 1]);
const filled = answerEverywhere(answerEverywhere(waiting, zoya, defaults), p9);
check("and given the same answer", filled.map((r) => [r.teacherId, r.roomNumber, r.subject]), [["t1", 5, ""], ["t1", 5, "Maths"], ["", null, ""]]);

const calls: string[] = [];
const fakeApi = async (path: string, options?: RequestInit) => {
  calls.push(`${options?.method ?? "GET"} ${path} ${options?.body ?? ""}`.trim());
  if (path === "/schedule/teacher-profiles") return [{ id: "t1", aliases: ["ayesha k"] }];
  if (path === "/schedule/rooms") return [{ number: 4, name: "Room 4", capacity: 20, active: false, aliases: ["p8"] }, { number: 5, name: "Room 5", capacity: 30, active: true, aliases: [] }];
  return {};
};
async function saving() {
  await saveName({ kind: "batch", printed: "9th Nayan", targetId: "b1", targetName: "Sanyam", tempId: "" }, fakeApi);
  await saveName(zoya, fakeApi);
  await saveName(p9, fakeApi);
  await saveName({ ...p9, printed: "P8", targetId: "4" }, fakeApi);
  check("each is added to what is saved now, and nothing else is changed", calls, [
    'POST /schedule/batches/b1/aliases {"alias":"9th Nayan"}',
    "GET /schedule/teacher-profiles",
    'PUT /schedule/teacher-profiles/t1 {"aliases":["ayesha k","zoya ma am"]}',
    "GET /schedule/rooms",
    'PUT /schedule/rooms {"rooms":[{"number":4,"name":"Room 4","capacity":20,"active":false,"aliases":["p8"]},{"number":5,"name":"Room 5","capacity":30,"active":true,"aliases":["p9"]}]}',
    // Already room 4's: read, and nothing to save.
    "GET /schedule/rooms",
  ]);
}

console.log("\nRooms");
const listed = parseRooms([{ number: 2, name: "Room 2", aliases: ["p2"] }, { number: 3, name: "Hall" }]);
check("a room keeps its short names; a room without any has an empty list", listed.map((r) => r.aliases), [["p2"], []]);
check("a class without a room", [roomName(listed, null), roomName(listed, 3)], ["No room", "Hall"]);

console.log("\nRoom occupancy");
const session = (over: Partial<OccupancySession>): OccupancySession => ({
  ids: ["a"],
  roomNumber: null,
  start: "16:00",
  end: "17:00",
  subject: "Maths",
  kind: "class",
  classLevel: "9",
  batches: [],
  teacherName: "",
  scheduleType: "custom",
  clash: false,
  ...over,
});
const occupancy = (roomNumber: number | null, clash = roomNumber !== null) =>
  buildOccupancyGrid(
    {
      date: "2026-12-16",
      dayOfWeek: 3,
      holiday: null,
      rooms: [{ number: 1, name: "Room 1", capacity: 0, active: true, aliases: [] }],
      sessions: [session({ ids: ["a"], roomNumber, clash }), session({ ids: ["b"], roomNumber, classLevel: "10", clash })],
    },
    [{ start: "16:00", end: "17:00", label: "4-5" }],
  );
check("two classes in one room clash", occupancy(1).summary.clashCells, 1);
check("two that one teacher takes together do not", [occupancy(1, false).summary.clashCells, occupancy(1, false).summary.occupied], [0, 1]);
check("two classes without a room do not", [occupancy(null).summary.clashCells, occupancy(null).summary.withoutRoom], [0, 2]);

console.log("\nTime slots");
check("evening is the API's default view", timeSlotsPath("evening"), "/schedule/timeslots");
check("the other views ask for themselves", ["morning", "morning2", "all"].map((v) => timeSlotsPath(v as "morning")), [
  "/schedule/timeslots?view=morning",
  "/schedule/timeslots?view=morning2",
  "/schedule/timeslots?view=all",
]);
const slots = [{ start: "09:00", end: "10:00", label: "9:00 AM - 10:00 AM" }];
check("a slot list is read as it is", readTimeSlots(slots), slots);
const long = { start: "09:00", end: "11:00", label: "9:00 AM - 11:00 AM" };
const odd = { start: "13:30", end: "15:30", label: "1:30 PM - 3:30 PM" };
check("a two-hour class does not stretch its column; a new start time gets one", extraSlots(slots, [long, odd]), [odd]);
check("anything else is not a slot list", [readTimeSlots({ error: "x" }), readTimeSlots([{ start: 9 }]), readTimeSlots(null)], [null, null, null]);

console.log("\nWho sees the edit controls");
check("an admin (every permission)", canEditTimetable(["schedule.manage", "classes.manage", "students.read"]), true);
check("a teacher (schedule.manage, no classes.manage)", canEditTimetable(["schedule.manage", "attendance.mark"]), false);
check("classes.manage alone", canEditTimetable(["classes.manage"]), false);
check("permissions not known yet: shown, the server decides", [canEditTimetable(undefined), canEditTimetable([])], [true, true]);

console.log("\nThe page");
const page = fs.readFileSync(
  path.join(__dirname, "..", "..", "src", "app", "dashboard", "admin", "app-management", "schedule", "page.tsx"),
  "utf8",
);
check("builds its request with schedulePayload", /schedulePayload\(formData/.test(page), true);
check("keeps no copy of the default slots", /DEFAULT_(MORNING|MORNING2|EVENING)_TIME_SLOTS|\{ start: "\d\d:\d\d", end:/.test(page), false);
check("loads every view from the API", /timeSlotsPath\(view\)/.test(page), true);
check('does not force class "7" to have no batches', /classLevel\?\.trim\(\) === "7"/.test(page), false);
check("gates its edit controls", (page.match(/canEditClasses/g) ?? []).length >= 8, true);
check("opens a class without a room as one, not as Room 1", /roomNumber: schedule\.roomNumber \?\? null/.test(page), true);
check("keeps a class's note and other teachers when it is edited", /notes: schedule\.notes/.test(page) && /coTeachers: schedule\.coTeachers/.test(page), true);
const rooms = fs.readFileSync(path.join(__dirname, "..", "..", "src", "components", "admin", "app-management", "ManageRoomsConfig.tsx"), "utf8");
check("saving the rooms keeps their short names", /aliases: room\.aliases,\s*\}\)\)/.test(rooms), true);

const importFlow = fs.readFileSync(path.join(__dirname, "..", "..", "src", "components", "admin", "app-management", "ScheduleImportFlow.tsx"), "utf8");
check("the import no longer adds classes itself", /schedule\/bulk/.test(importFlow), false);
check("a draft is not kept in the browser's session any more", /scheduleImport_draft/.test(importFlow), false);
check("publishing names the draft and the version that were compared, and what was confirmed", /draftUpdatedAt: preview\.draftUpdatedAt,\s*fromVersion: preview\.publishedVersion,\s*confirmed,/.test(importFlow), true);
check("Publish waits until every question is ticked", /disabled=\{busy !== null \|\| !allConfirmed\(preview\.confirmations, confirmed\)\}/.test(importFlow), true);
const versionsPanel = fs.readFileSync(path.join(__dirname, "..", "..", "src", "components", "admin", "app-management", "ScheduleVersionsPanel.tsx"), "utf8");
check("restoring sends what was confirmed, and offers no Restore for an unpublish", [/fromVersion: chosen\.preview\.publishedVersion, confirmed/.test(versionsPanel), /!canRestore\(version\) \? null/.test(versionsPanel)], [true, true]);
check("the page's Unpublish asks first and names the version it saw", [/unpublishQuestion\(dayStatus\.day/.test(page), /dayPath\(dateStr, "\/unpublish"\)/.test(page), /fromVersion: dayStatus\.day\.publishedVersion/.test(page), /onUnpublish=\{handleUnpublish\}/.test(page)], [true, true, true, true]);
check("one class is saved again with the yes the server asked for", /confirmed: asked\.map\(\(\{ rule \}\) => rule\)/.test(page), true);
check("the import starts on the date shown, which starts on today in IST", [/useState\(dateKey\)/.test(importFlow), /useState<string>\(\(\) => todayKey\(\)\)/.test(page)], [true, true]);

console.log("\nA date's status");
const day = (over: Partial<DayStatus> = {}): DayStatus => ({
  dateKey: "2026-12-16",
  status: "published",
  publishedVersion: 3,
  // 5:12 PM in IST.
  publishedAt: "2026-12-16T11:42:00.000Z",
  publishedBy: "Asha",
  draft: null,
  ...over,
});
check("a moment is told in IST", [momentLabel("2026-12-16T19:00:00.000Z"), momentLabel(null), momentLabel("x")], ["17 Dec, 12:30 AM", "", ""]);
check("published: which version, when, by whom", publishedLabel(day()), { title: "Published v3", detail: "16 Dec, 5:12 PM by Asha" });
check("published before versions were kept", publishedLabel(day({ publishedVersion: 0, publishedAt: null, publishedBy: "" })).title, "Published");
check("neither: the weekly timetable shows", [publishedLabel(null), publishedLabel(day({ status: "draft" })).title], [
  { title: "Not published", detail: "The weekly timetable shows on this date." },
  "Not published",
]);
check(
  "a draft: from what, when, by whom, what is open",
  draftLabel({ updatedAt: "2026-12-16T11:50:00.000Z", updatedBy: "Ravi", source: { type: "excel", fileName: "Daily.xlsx" }, errors: 2 }),
  "from Daily.xlsx, saved 16 Dec, 5:20 PM by Ravi. 2 to fix.",
);
check("a half-typed year is not a date to import", ["0002-12-16", "0202-12-16", "", "2026-02-30", "2026-12-16"].map(isScheduleDate), [false, false, false, false, true]);

const version = (over: Partial<DayVersion>): DayVersion => ({
  version: 2,
  action: "publish",
  restoredFrom: null,
  source: { type: "excel", fileName: "Daily.xlsx" },
  summary: { added: 0, changed: 1, removed: 0 },
  classes: 18,
  publishedAt: "2026-12-16T11:42:00.000Z",
  publishedBy: "Asha",
  ...over,
});
check(
  "what each version was",
  [{}, { action: "edit" }, { action: "clear" }, { action: "restore", restoredFrom: 1 }, { source: { type: "photo" } }].map((v) => versionLabel(version(v as Partial<DayVersion>))),
  ["Published from Daily.xlsx", "Edited by hand", "Day cleared", "Version 1 restored", "Published from a photo"],
);
check("and its classes", [versionDetail(version({})), versionDetail(version({ classes: 0, summary: { added: 0, changed: 0, removed: 18 } }))], [
  "16 Dec, 5:12 PM by Asha · 18 classes · 1 changed",
  "16 Dec, 5:12 PM by Asha · no classes · 18 removed",
]);

console.log("\nBefore and after publishing");
check("the counts", [changeLabel({ added: 3, changed: 1, removed: 2 }), changeLabel({ added: 0, changed: 0, removed: 0 })], ["3 new, 1 changed, 2 removed", "No changes"]);
const preview = (over: Partial<DayPreview>): DayPreview => ({
  firstPublish: false,
  publishedVersion: 1,
  valid: true,
  issues: [],
  draftUpdatedAt: null,
  changed: true,
  summary: { added: 0, changed: 1, removed: 0, unchanged: 17 },
  messages: { batches: [], teachers: [] },
  ...over,
});
check("a change", /^18 classes on this date\. .*only the people below are told\.$/.test(previewSentence(preview({}))), true);
check("the same file again", previewSentence(preview({ changed: false })), "These are exactly the classes already published. Nothing is written and nobody is told.");
check("a day left without classes", /no classes left.*weekly timetable does not come back/.test(previewSentence(preview({ summary: { added: 0, changed: 0, removed: 4, unchanged: 0 } }))), true);
check(
  "who was told",
  [
    publishedSentence({ changed: true, version: 2, firstPublish: false, summary: { added: 0, changed: 1, removed: 0 }, message: "", notified: { batches: ["Class 9 Sanyam"], teachers: ["Nitesh", "Garima"] } }),
    publishedSentence({ changed: false, version: 2, firstPublish: false, summary: { added: 0, changed: 0, removed: 0 }, message: "", notified: { batches: [], teachers: [] } }),
  ],
  ["1 changed. 1 batch and 2 teachers notified.", "These classes were already published. Nothing was written and nobody was told."],
);

console.log("\nClear Day asks first");
check("a published day: how many, and that the weekly timetable stays away", /^Clear Wed\? 4 classes will be removed.*weekly timetable will not show/.test(clearDayQuestion(day(), 4, "Wed") ?? ""), true);
check("classes from before versions count as published", /^Clear Wed\?/.test(clearDayQuestion(null, 4, "Wed") ?? ""), true);
check("a date that only has weekly classes", /^Publish Wed with no classes\?/.test(clearDayQuestion(null, 0, "Wed") ?? ""), true);
check("a date already without any: nothing to ask", clearDayQuestion(day(), 0, "Wed"), null);

console.log("\nUnpublishing a date");
check("an unpublished date: when it was withdrawn, and that the weekly timetable shows", publishedLabel(day({ status: "unpublished", publishedAt: "2026-12-17T04:30:00.000Z", publishedBy: "Asha" })), {
  title: "Unpublished",
  detail: "Withdrawn 17 Dec, 10:00 AM by Asha. The weekly timetable shows on this date.",
});
check("its version entry", [versionLabel(version({ action: "unpublish", classes: 0, summary: { added: 0, changed: 0, removed: 18 } })), versionDetail(version({ action: "unpublish", classes: 0, summary: { added: 0, changed: 0, removed: 18 } }))], [
  "Unpublished",
  "16 Dec, 5:12 PM by Asha · 18 classes switched off",
]);
check("an unpublish cannot be restored; anything else can", [canRestore(version({ action: "unpublish" })), canRestore(version({})), canRestore(version({ action: "clear" }))], [false, true, true]);
const unpublishAsk = unpublishQuestion(day(), 4, "Wed") ?? "";
check("the question: what is switched off, who is told, and that the versions stay", [/^Unpublish Wed\? Its 4 classes are switched off and the weekly timetable shows/.test(unpublishAsk), /notified that its schedule was withdrawn/.test(unpublishAsk), /counts as a first publish/.test(unpublishAsk)], [true, true, true]);
check("a published date without classes can be unpublished too", /^Unpublish Wed\? The weekly timetable/.test(unpublishQuestion(day(), 0, "Wed") ?? ""), true);
check("a date that is not published: nothing to ask", [unpublishQuestion(null, 0, "Wed"), unpublishQuestion(day({ status: "unpublished" }), 0, "Wed")], [null, null]);
check(
  "what it did",
  [
    unpublishedSentence({ changed: true, version: 4, firstPublish: false, summary: { added: 0, changed: 0, removed: 4 }, message: "", notified: { batches: ["Class 9 Sanyam", "Class 10 JEE"], teachers: ["Nitesh"] } }),
    unpublishedSentence({ changed: true, version: 4, firstPublish: false, summary: { added: 0, changed: 0, removed: 0 }, message: "", notified: { batches: [], teachers: [] } }),
  ],
  ["4 classes switched off. 2 batches and 1 teacher notified.", "Nobody had to be told."],
);

console.log("\nWhat the admin confirms before publishing");
const asked = [
  { rule: "datePast" as const, message: "Wed 16 Dec is already over." },
  { rule: "combinedAcrossClasses" as const, message: "Combined across classes: Class 9 Sanyam + Class 10 JEE, 4:30 PM with Priyanshu." },
];
check("each question must be ticked; none asked is nothing to tick", [allConfirmed(asked, []), allConfirmed(asked, ["datePast"]), allConfirmed(asked, ["combinedAcrossClasses", "datePast"]), allConfirmed(undefined, []), allConfirmed([], [])], [false, false, true, true, true]);
const needsYes = Object.assign(new Error("Confirm this first"), { data: { code: "CONFIRMATION_NEEDED", confirmations: asked } });
check("a refusal that asks: its questions; any other error: none", [confirmationsOf(needsYes).map((c) => c.rule), confirmationsOf(Object.assign(new Error("x"), { data: { code: "DAY_CHANGED" } })), confirmationsOf(new Error("offline")), confirmationsOf(null)], [["datePast", "combinedAcrossClasses"], [], [], []]);
check("one class: the server's words, then whether to save anyway", confirmQuestion(asked.slice(1)), "Combined across classes: Class 9 Sanyam + Class 10 JEE, 4:30 PM with Priyanshu.\n\nSave it anyway?");

console.log("\nThe published day, as it is read");
const info = (over: Partial<DayInfo> = {}): DayInfo => ({
  dateKey: "2026-12-16",
  dayOfWeek: 3,
  source: "daily",
  publishedVersion: 2,
  publishedAt: "2026-12-16T10:42:00.000Z",
  updatedAt: "2026-12-16T10:42:00.000Z",
  ...over,
});
const thatEvening = new Date("2026-12-16T13:00:00Z");
check(
  "updated today: the time; another day: the day too; published once, or never: nothing",
  [
    updatedLabel(info(), thatEvening),
    updatedLabel(info(), new Date("2026-12-16T19:00:00Z")), // already the 17th in IST
    updatedLabel(info({ publishedVersion: 1, updatedAt: null }), thatEvening),
    updatedLabel(null, thatEvening),
  ],
  ["Updated at 4:12 PM", "Updated 16 Dec, 4:12 PM", "", ""],
);
check(
  "for staff: the version, or that it is the weekly timetable",
  [
    daySourceLabel(info(), thatEvening),
    daySourceLabel(info({ publishedVersion: 1, updatedAt: null }), thatEvening),
    daySourceLabel(info({ publishedVersion: null, publishedAt: null, updatedAt: null }), thatEvening),
    daySourceLabel(info({ source: "weekly", publishedVersion: null, publishedAt: null, updatedAt: null }), thatEvening),
  ],
  [
    "Published, version 2 · Updated at 4:12 PM",
    "Published, version 1 · 16 Dec, 4:12 PM",
    "Published",
    "Nothing is published for this date, so it shows the weekly timetable.",
  ],
);
check(
  "an older server's bare list is a day without its version",
  [readDay([{ _id: "a" }]), readDay({ day: info(), classes: [{ _id: "a" }] }).day?.publishedVersion, readDay(null)],
  [{ day: null, classes: [{ _id: "a" }] }, 2, { day: null, classes: [] }],
);
const dayClass = (over: Partial<DayClass>): DayClass => ({
  _id: "c",
  type: "class",
  scheduleType: "custom",
  subject: "Maths",
  classLevel: "9",
  batches: ["Sanyam"],
  startTimeSlot: "16:30",
  endTimeSlot: "17:30",
  ...over,
});
check(
  "who a class is for: the server's words, or put together from an older one's",
  [audienceLabel(dayClass({ classLabel: "Class 9 · Sanyam, ICSE" })), audienceLabel(dayClass({})), audienceLabel(dayClass({ batches: [] }))],
  ["Class 9 · Sanyam, ICSE", "Class 9 · Sanyam", "Class 9"],
);
check(
  "a room by its name; nothing for a class without one",
  [roomLabelOf({ roomNumber: 14, roomName: "P3" }), roomLabelOf({ roomNumber: 4 }), roomLabelOf({ roomNumber: null, roomName: "No room" })],
  ["P3", "Room 4", ""],
);

console.log("\nThe draft on the server, and saving a remembered name");
saving()
  .then(drafts)
  .catch((err) => check("saves", String(err), ""))
  .then(() => {
    if (failures) {
      console.log(`\n${failures} check(s) failed.`);
      process.exit(1);
    }
    console.log("\nAll schedule form checks passed.");
  });
