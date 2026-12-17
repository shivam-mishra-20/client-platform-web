/**
 * The admin schedule page's request body, time slots and edit controls
 * (schedule-import phase 2).
 *
 *   - Picked students are sent as `students` (the API's field). They used to
 *     go as `selectedStudents`, which the API dropped.
 *   - Time slots come from GET /schedule/timeslots for every view; the page
 *     keeps no copy of the defaults.
 *   - Add / edit / delete need schedule.manage AND classes.manage, as on the
 *     API; a teacher's permissions (schedule.manage only) do not show them.
 *   - Class 7 is not forced to have no batches.
 *
 *   npm run verify:schedule-form
 */

import fs from "fs";
import path from "path";
import { schedulePayload, type ScheduleFormState } from "../src/lib/schedule/schedulePayload";
import { readTimeSlots, timeSlotsPath } from "../src/lib/schedule/timeSlots";
import { canEditTimetable } from "../src/lib/schedule/timetableAccess";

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

if (failures) {
  console.log(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll schedule form checks passed.");
