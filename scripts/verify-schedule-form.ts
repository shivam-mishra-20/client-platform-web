/**
 * The admin schedule page's request body, time slots and edit controls
 * (schedule-import phase 2), and what the daily sheet added to them (phase 3).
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
 *
 *   npm run verify:schedule-form
 */

import fs from "fs";
import path from "path";
import { schedulePayload, type ScheduleFormState } from "../src/lib/schedule/schedulePayload";
import { readTimeSlots, timeSlotsPath } from "../src/lib/schedule/timeSlots";
import { canEditTimetable } from "../src/lib/schedule/timetableAccess";
import { readAliases, withAlias } from "../src/lib/schedule/aliases";
import { coTeachersWithout, teacherNames, teachersLabel } from "../src/lib/schedule/teachers";
import { chooseRoom, chooseTeachers, missingRoomLabel, type ReviewRow } from "../src/lib/schedule/importReview";
import { parseRooms, roomName } from "../src/lib/schedule/rooms";
import { buildOccupancyGrid, type OccupancySession } from "../src/lib/schedule/roomOccupancy";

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
const occupancy = (roomNumber: number | null) =>
  buildOccupancyGrid(
    {
      date: "2026-12-16",
      dayOfWeek: 3,
      holiday: null,
      rooms: [{ number: 1, name: "Room 1", capacity: 0, active: true, aliases: [] }],
      sessions: [session({ ids: ["a"], roomNumber }), session({ ids: ["b"], roomNumber, classLevel: "10" })],
    },
    [{ start: "16:00", end: "17:00", label: "4-5" }],
  );
check("two classes in one room clash", occupancy(1).summary.clashCells, 1);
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

if (failures) {
  console.log(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll schedule form checks passed.");
