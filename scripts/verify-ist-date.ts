/**
 * The IST date helper (src/lib/istDate.ts), asserted directly.
 *
 * Every schedule date the admin pages send to the API is an IST "YYYY-MM-DD",
 * whatever the browser's timezone. These checks run once per process timezone
 * (UTC, India, New York, UTC+14) in child processes, because that independence
 * is the point. The cases sit on the 00:00–05:30 IST window, where the UTC
 * date is still the previous day, and on month and year ends.
 *
 *   npm run verify:ist-date
 */

import { spawnSync } from "child_process";
import {
  addDays,
  dateKeyOf,
  formatDateKey,
  isDateKey,
  nowMinutesIST,
  nowSlotIST,
  toDateKey,
  todayKey,
  weekdayOf,
} from "../src/lib/istDate";

const ZONES = ["UTC", "Asia/Kolkata", "America/New_York", "Pacific/Kiritimati"];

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
const at = (iso: string) => new Date(iso);

function runChecks() {
  check("23:59 IST is still the 15th", toDateKey(at("2026-12-15T18:29:59.999Z")), "2026-12-15");
  check("00:00 IST is the 16th", toDateKey(at("2026-12-15T18:30:00.000Z")), "2026-12-16");
  check("05:29 IST is the 16th (UTC says the 15th)", todayKey(at("2026-12-15T23:59:00.000Z")), "2026-12-16");
  check("1 Jan 00:00 IST is the new year", toDateKey(at("2026-12-31T18:30:00.000Z")), "2027-01-01");
  check("1 Feb 00:00 IST", toDateKey(at("2026-01-31T18:30:00.000Z")), "2026-02-01");
  check("leap day 2028", toDateKey(at("2028-02-28T18:30:00.000Z")), "2028-02-29");

  check("2026-12-16 is a Wednesday", weekdayOf("2026-12-16"), 3);
  check("2027-01-01 is a Friday", weekdayOf("2027-01-01"), 5);
  check("00:15 IST Monday is a Monday", weekdayOf(todayKey(at("2026-12-20T18:45:00.000Z"))), 1);

  check("addDays over a year end", addDays("2026-12-31", 1), "2027-01-01");
  check("addDays back over a month end", addDays("2027-03-01", -1), "2027-02-28");
  check("addDays onto a leap day", addDays("2028-03-01", -1), "2028-02-29");

  check("isDateKey real", isDateKey("2026-12-16"), true);
  check("isDateKey impossible", isDateKey("2026-02-30"), false);
  check("isDateKey timestamp", isDateKey("2026-12-16T00:00:00.000Z"), false);

  check("dateKeyOf a key", dateKeyOf("2026-12-16"), "2026-12-16");
  check("dateKeyOf a stored UTC-midnight date", dateKeyOf("2026-12-16T00:00:00.000Z"), "2026-12-16");
  check("dateKeyOf a device-midnight date from India", dateKeyOf("2026-12-15T18:30:00.000Z"), "2026-12-16");
  check("dateKeyOf nothing", dateKeyOf(undefined), null);
  check("dateKeyOf junk", dateKeyOf("16/12/2026"), null);

  check("nowMinutesIST at 00:00 IST", nowMinutesIST(at("2026-12-15T18:30:00.000Z")), 0);
  check("nowSlotIST at 09:30 IST", nowSlotIST(at("2026-12-16T04:00:00.000Z")), "09:30");

  check("formatDateKey en-IN", formatDateKey("2026-12-16"), "16/12/2026");
  check(
    "formatDateKey long label",
    formatDateKey("2027-01-01", "en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }),
    "Friday, January 1, 2027",
  );
}

const zone = process.env.IST_DATE_CHILD;
if (zone) {
  console.log(`\nprocess timezone ${zone}`);
  runChecks();
  process.exit(failures > 0 ? 1 : 0);
} else {
  let failed = 0;
  for (const tz of ZONES) {
    const result = spawnSync(process.execPath, [__filename], {
      env: { ...process.env, TZ: tz, IST_DATE_CHILD: tz },
      encoding: "utf8",
    });
    process.stdout.write(result.stdout || "");
    process.stderr.write(result.stderr || "");
    if (result.status !== 0) failed += 1;
  }
  if (failed > 0) {
    console.log(`\nIST date checks FAILED in ${failed} of ${ZONES.length} timezones.`);
    process.exit(1);
  }
  console.log(`\nAll IST date checks passed in ${ZONES.length} timezones.`);
}
