/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { apiFetch } from "@/lib/api";
import dynamic from "next/dynamic";
import { CalendarIcon, ClockIcon } from "lucide-react";

import AdminTimeSlotsConfig from "@/components/admin/app-management/AdminTimeSlotsConfig";
import CoTeacherPicker from "@/components/admin/app-management/CoTeacherPicker";
import ManageRoomsConfig from "@/components/admin/app-management/ManageRoomsConfig";
import TeacherNamesConfig from "@/components/admin/app-management/TeacherNamesConfig";
import RoomOccupancyView from "@/components/admin/app-management/RoomOccupancyView";
import { daySourceLabel, readDay, type DayInfo } from "@/lib/schedule/dayView";
import ScheduleDayBar from "@/components/admin/app-management/ScheduleDayBar";
import ScheduleImportFlow from "@/components/admin/app-management/ScheduleImportFlow";
import ScheduleVersionsPanel from "@/components/admin/app-management/ScheduleVersionsPanel";
import { toast } from "sonner";
import { useClassLevels, useClassValues, useTenant } from "@/lib/tenant/context";
import { bookableRooms, roomName, useScheduleRooms } from "@/lib/schedule/rooms";
import { useBrand } from "@/lib/useBrand";
import { addDays, dateKeyOf, formatDateKey, todayKey, weekdayOf } from "@/lib/istDate";
import {
  clearDayQuestion,
  confirmationsOf,
  confirmQuestion,
  dayPath,
  readDayStatus,
  refusalCode,
  unpublishedSentence,
  unpublishQuestion,
  type DayPublished,
  type DayStatus,
} from "@/lib/schedule/scheduleDays";
import { schedulePayload } from "@/lib/schedule/schedulePayload";
import { coTeachersWithout, teacherNames as namesOfTeachers, teachersLabel, type CoTeacher } from "@/lib/schedule/teachers";
import { extraSlots, readTimeSlots, timeSlotsPath, type TimeSlot, type TimeSlotView } from "@/lib/schedule/timeSlots";
import { canEditTimetable } from "@/lib/schedule/timetableAccess";

// Dynamically import AdminBatchManagement to avoid SSR issues
const AdminBatchManagement = dynamic(
  () => import("@/components/admin/AdminBatchManagement"),
  { ssr: false }
);

type ScheduleType = "regular" | "custom";
type EventType = "class" | "exam" | "event" | "holiday";

interface Schedule {
  _id: string;
  title: string;
  scheduleType: ScheduleType;
  type: EventType;
  dayOfWeek?: number;
  startTimeSlot: string;
  endTimeSlot: string;
  date?: string;
  /** IST day of a dated (custom) class, "YYYY-MM-DD" (from the API). */
  dateKey?: string;
  subject: string;
  classLevel: string;
  batch: string;
  batches?: string[];
  batchLabel?: string;
  /** Null when the class has no room. */
  roomNumber?: number | null;
  teacherName?: string;
  teacherId?: string;
  coTeachers?: CoTeacher[];
  notes?: string;
  students?: string[];
}

interface Batch {
  _id: string;
  name: string;
  classLevels: string[];
  isDefault: boolean;
}

interface Teacher {
  id: string;
  name: string;
  email?: string;
  firebaseUid?: string;
  source?: "firebase" | "mongodb";
}

interface Student {
  id: string;
  name: string;
  email?: string;
  classLevel?: string;
  batch?: string;
  source?: "firebase" | "mongodb";
}

const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
/* Tenant-aware below: the organization's own list when it has configured one,
   this list when it has not. See lib/tenant/context.ts. */
interface LeaveRecord {
  teacherId: string;
  teacherName?: string;
  startDate: string;
  endDate: string;
}

const FALLBACK_CLASS_LEVELS = ["7", "8", "9", "10", "11", "12"];

// Time slots: from GET /schedule/timeslots (lib/schedule/timeSlots.ts), the
// institute's saved slots or the backend's defaults. No copy is kept here.

function parseHHMMToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((v) => Number(v));
  return h * 60 + m;
}

function minutesToHHMM(totalMinutes: number): string {
  const minutesInDay = 24 * 60;
  const normalized = ((totalMinutes % minutesInDay) + minutesInDay) % minutesInDay;
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function to12HourLabel(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const hours24 = Number(hStr);
  const minutes = Number(mStr);
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(minutes).padStart(2, "0")} ${period}`;
}

function buildTimeSlot(start: string, end: string): TimeSlot {
  return {
    start,
    end,
    label: `${to12HourLabel(start)} - ${to12HourLabel(end)}`,
  };
}

function mergeTimeSlotCollections(
  ...collections: Array<TimeSlot[] | undefined>
): TimeSlot[] {
  const slotMap = new Map<string, TimeSlot>();

  collections.forEach((collection) => {
    if (!Array.isArray(collection)) return;

    collection.forEach((slot) => {
      if (!slot?.start || !slot?.end) return;

      const existing = slotMap.get(slot.start);
      if (!existing) {
        slotMap.set(
          slot.start,
          slot.label?.trim() ? slot : buildTimeSlot(slot.start, slot.end)
        );
        return;
      }

      if (existing.end !== slot.end) {
        const existingDuration = parseHHMMToMinutes(existing.end) - parseHHMMToMinutes(existing.start);
        const nextDuration = parseHHMMToMinutes(slot.end) - parseHHMMToMinutes(slot.start);
        if (nextDuration > existingDuration) {
          slotMap.set(slot.start, slot.label?.trim() ? slot : buildTimeSlot(slot.start, slot.end));
        }
      }
    });
  });

  return Array.from(slotMap.values()).sort(
    (a, b) => parseHHMMToMinutes(a.start) - parseHHMMToMinutes(b.start)
  );
}

function getScheduleBatches(schedule: Partial<Schedule>): string[] {
  const multiple = Array.isArray(schedule.batches)
    ? schedule.batches.map((batch) => batch?.trim()).filter(Boolean) as string[]
    : [];

  if (multiple.length > 0) {
    return Array.from(new Set(multiple));
  }

  const single = schedule.batch?.trim();
  return single ? [single] : [];
}

function getBatchDisplayLabel(schedule: Partial<Schedule>): string {
  if (schedule.batchLabel?.trim()) {
    return schedule.batchLabel;
  }
  const batches = getScheduleBatches(schedule);
  return batches.length > 0 ? batches.join(", ") : "No batch";
}

const TestBadge = () => (
  <span className="ml-1 rounded bg-violet-100 px-1 py-px align-middle text-[9px] font-bold uppercase text-violet-700">Test</span>
);

/** The first line of a class in an exported sheet: "Test: Biology". */
const exportTitle = (s: Pick<Schedule, "type" | "subject">) => (s.type === "exam" ? `Test: ${s.subject}` : s.subject);

/** A class's own hours, when its column does not say them. */
const OwnTime = ({ time }: { time: string }) =>
  time ? <p className="text-[10px] font-medium text-slate-700">{time}</p> : null;

/** "Extra Class" and the like, under a class in the grids. */
const CellNotes = ({ notes }: { notes?: string }) =>
  notes ? (
    <p className="mt-0.5 truncate text-[10px] text-sky-700" title={notes}>
      {notes}
    </p>
  ) : null;

const HiddenClasses = ({ count }: { count: number }) =>
  count ? (
    <p className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-2 text-sm text-sky-800">
      <strong>{count}</strong> class{count === 1 ? " is" : "es are"} outside the time slots shown. Choose{" "}
      <strong>All Slots</strong> in Time Slots above to include {count === 1 ? "it" : "them"}.
    </p>
  ) : null;

export default function ScheduleManagement() {
  const CLASS_LEVELS = useClassValues(FALLBACK_CLASS_LEVELS);
  // ── Rooms ─────────────────────────────────────────────────────────────────
  // From `/schedule/rooms`: each room has a PERMANENT number (what a schedule's
  // `roomNumber` stores) and an editable name. Always label with
  // `roomName(scheduleRooms, n)` — never "Room " + n — so a renamed room reads
  // the same in the grid, the form and every export. Edited via Manage Rooms.
  const { rooms: scheduleRooms, reload: reloadRooms } = useScheduleRooms();
  const [roomsVersion, setRoomsVersion] = useState(0);
  const defaultRoomNumber = scheduleRooms.find((room) => room.active)?.number ?? 1;
  const CLASS_LEVEL_DEFS = useClassLevels([]);
  // Add, edit, delete, Clear Day, Upload and the slot/room settings need the
  // API's own two permissions (lib/schedule/timetableAccess.ts). Anyone else
  // who reaches this page sees the timetable only.
  const tenant = useTenant();
  const canEditClasses = canEditTimetable(tenant.context?.permissions);

  // ── The institute printed on exported spreadsheets ───────────────────────
  // An exported duty chart or timetable leaves the building — it is printed and
  // circulated. Five places hardcoded "Abhigyan Gurukull" into workbook
  // metadata and footers, so every tenant's export carried another institute's
  // name. The brand comes from the account: its organization, or — for a
  // legacy account — the legacy source's profile, as before.
  const brand = useBrand();
  // Used by the workbook metadata, the footers AND the five headline
  // banners. The banners were literal until this consolidation, which
  // meant a printed duty chart could carry one institute's name in the
  // heading and another's in the footer.
  const instituteName = brand.name;

  /**
   * The organization's own label for a class key.
   *
   * `Class {key}` was fine while every key was a number. It is not fine for a
   * coaching institute whose levels include "dropper", which rendered as
   * "Class dropper" — the label is configured precisely so it does not have to
   * be synthesised. Falls back to the old form for any key with no definition,
   * so nothing regresses where configuration is absent.
   */
  const classLabel = useCallback(
    (key: string | number) => {
      const found = CLASS_LEVEL_DEFS.find((level) => level.key === String(key));
      return found?.label ?? `Class ${key}`;
    },
    [CLASS_LEVEL_DEFS],
  );
  const [activeTab, setActiveTab] = useState<"regular" | "custom" | "batches" | "daily_view" | "room_occupancy">(
    "regular"
  );
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [timeSlots, setTimeSlots] = useState<TimeSlot[]>([]);
  const [dynamicTimeSlots, setDynamicTimeSlots] = useState<TimeSlot[]>([]);
  const [timeSlotView, setTimeSlotView] = useState<TimeSlotView>("evening");
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  // The import screen, while it is open: the date it starts from, and whether
  // it goes on with that date's draft.
  const [importing, setImporting] = useState<{ dateKey: string; openDraft: boolean } | null>(null);
  const [versionsOf, setVersionsOf] = useState<string | null>(null);
  // Whether the date on the Custom tab is published or being drafted, and how
  // many classes it has. Kept with its date: an answer for another is not shown.
  const [dayStatus, setDayStatus] = useState<
    { dateKey: string; day: DayStatus | null; failed: boolean; classes: number } | null
  >(null);
  // What the Daily View's classes come from: a published day, or the weekly timetable.
  const [viewedDay, setViewedDay] = useState<DayInfo | null>(null);
  const [editingSchedule, setEditingSchedule] = useState<Schedule | null>(null);
  const [teachersOnLeave, setTeachersOnLeave] = useState<string[]>([]); // Teacher IDs on approved leave
  const [allowCustomRegularTime, setAllowCustomRegularTime] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  // Filters
  const [filterClass, setFilterClass] = useState("11");
  const [filterBatch, setFilterBatch] = useState("");
  const [filterDay] = useState(1); // Monday default (setter unused)
  // The day shown by the daily views, as an IST date ("YYYY-MM-DD"): the
  // institute's day, whatever the browser's timezone.
  const [customDateKey, setCustomDateKey] = useState<string>(() => todayKey());

  // Form state
  const [formData, setFormData] = useState({
    title: "",
    scheduleType: "regular" as ScheduleType,
    type: "class" as EventType,
    dayOfWeek: 1,
    startTimeSlot: "",
    endTimeSlot: "",
    date: "",
    subject: "",
    classLevel: "11",
    batch: "",
    batches: [] as string[],
    roomNumber: 1 as number | null,
    teacherId: "",
    coTeachers: [] as CoTeacher[],
    notes: "",
    selectedStudents: [] as string[],
  });

  // Fetch students based on selected class and batch selection
  useEffect(() => {
    const fetchStudents = async () => {
      if (!formData.classLevel) {
          setStudents([]);
          return;
      }
  
      try {
        const params = new URLSearchParams();
        if (formData.classLevel) params.append('classLevel', formData.classLevel);
        // For multiple selected batches, fetch by class and filter client-side.
        if (formData.batches.length === 1) params.append('batch', formData.batches[0]);
        
        // Use the newly created endpoint that fetches from both Mongo and Firebase
        const res: unknown = await apiFetch(`/schedule/students?${params.toString()}`);
        if (res) {
          setStudents(Array.isArray(res) ? res as Student[] : []);
        }
      } catch (error) {
        console.error("Error fetching students:", error);
      }
    };
    fetchStudents();
  }, [formData.classLevel, formData.batches]);

  // Refetch teachers on leave when date changes in the form
  useEffect(() => {
    if (isModalOpen && formData.date) {
      fetchTeachersOnLeave(formData.date);
    } else if (isModalOpen && formData.scheduleType === "regular" && formData.dayOfWeek) {
      // For regular schedule, check this week's occurrence of this day (IST)
      const today = todayKey();
      fetchTeachersOnLeave(addDays(today, formData.dayOfWeek - weekdayOf(today)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.date, formData.dayOfWeek, isModalOpen]);

  // Timetable grid state
  // Regular: grid[dayIndex][timeSlot] -> Schedule
  // Custom: grid[classLevel][batch][timeSlot] -> Schedule
  type TimetableGrid = Record<string, Record<string, Schedule>> | Record<string, Record<string, Record<string, Schedule>>>;
  const [timetableGrid, setTimetableGrid] = useState<TimetableGrid>({});

  const filteredDynamicTimeSlots = useMemo(() => {
    if (timeSlotView === "all") return dynamicTimeSlots;
    const allowedStarts = new Set(timeSlots.map((slot) => slot.start));
    return dynamicTimeSlots.filter((slot) => {
      // On the regular tab always show occupied slots so existing classes are never hidden
      if (activeTab === "regular") {
        const grid = timetableGrid as Record<string, Record<string, Schedule>>;
        const isOccupied = Object.values(grid).some(
          (daySlots) => daySlots[slot.start] != null
        );
        if (isOccupied) return true;
      }
      return allowedStarts.has(slot.start);
    });
  }, [dynamicTimeSlots, timeSlots, timeSlotView, activeTab, timetableGrid]);

  const visibleTimeSlots = useMemo(
    () => mergeTimeSlotCollections(timeSlots, extraSlots(timeSlots, filteredDynamicTimeSlots)),
    [timeSlots, filteredDynamicTimeSlots]
  );

  // Start times of the day's classes (Custom and Daily tabs). Those at no column
  // on screen are counted: the Evening view hides the morning block, and the
  // grid alone would not say so.
  const [dayStarts, setDayStarts] = useState<string[]>([]);
  const hiddenClasses = useMemo(() => {
    const shown = new Set(visibleTimeSlots.map((slot) => slot.start));
    return dayStarts.filter((start) => !shown.has(start)).length;
  }, [dayStarts, visibleTimeSlots]);

  /** The class's own time, when it does not end with its column: "5:30 PM - 7:30 PM". */
  const ownTime = (s: Pick<Schedule, "startTimeSlot" | "endTimeSlot">) => {
    const column = visibleTimeSlots.find((slot) => slot.start === s.startTimeSlot);
    return column && s.endTimeSlot && column.end !== s.endTimeSlot
      ? buildTimeSlot(s.startTimeSlot, s.endTimeSlot).label
      : "";
  };

  const getDefaultEndTime = (start: string) => {
    const matchingSlot = visibleTimeSlots.find((slot) => slot.start === start);
    if (matchingSlot) return matchingSlot.end;
    return minutesToHHMM(parseHHMMToMinutes(start) + 60);
  };

  const loadInitialData = async () => {
    try {
      setLoading(true);

      const batchesData = await apiFetch('/schedule/batches');
      const normalizedBatches = Array.isArray(batchesData) ? (batchesData as Batch[]) : [];
      setBatches(normalizedBatches);

      // Fetch teachers from MongoDB only (not Firebase)
      const teachersData = await apiFetch('/schedule/teachers');
      setTeachers((teachersData as any[]).map((t: Teacher & { _id?: string }) => ({
        id: t._id || t.id,
        name: t.name,
        email: t.email,
        firebaseUid: t.firebaseUid,
        source: 'mongodb'
      })));

      const defaultBatch = normalizedBatches.find((batch) => batch.classLevels.includes(filterClass))?.name || "";
      setFilterBatch(defaultBatch);
    } catch (error) {
      console.error("Failed to load initial data:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitialData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Initial load only

  // The selected view's slots, from the API. An answer for a view that is no
  // longer selected (a quick switch) is ignored. On failure the slots shown
  // stay as they were.
  const slotRequest = useRef(0);
  const loadTimeSlots = useCallback(async (view: TimeSlotView) => {
    const request = ++slotRequest.current;
    try {
      const slots = readTimeSlots(await apiFetch(timeSlotsPath(view)));
      if (request !== slotRequest.current) return;
      if (slots) setTimeSlots(slots);
      else toast.error("Could not read the time slots.");
    } catch {
      if (request === slotRequest.current) toast.error("Could not load the time slots.");
    }
  }, []);

  useEffect(() => {
    loadTimeSlots(timeSlotView);
  }, [timeSlotView, loadTimeSlots]);

  useEffect(() => {
    if (!isModalOpen) return;
    if (formData.scheduleType !== 'regular') return;
    if (allowCustomRegularTime) return;
    if (!visibleTimeSlots.length) return;

    const exists = visibleTimeSlots.some((t) => t.start === formData.startTimeSlot);
    if (exists) return;

    setFormData((prev) => ({
      ...prev,
      startTimeSlot: visibleTimeSlots[0].start,
      endTimeSlot: visibleTimeSlots[0].end,
    }));
  }, [visibleTimeSlots, isModalOpen, formData.scheduleType, formData.startTimeSlot, allowCustomRegularTime]);

  useEffect(() => {
    // ── Only the REGULAR tab needs a class before it can load ─────────────
    // Its query is per-class (`/schedule/timetable?classLevel=…`). The custom
    // and daily grids fetch a whole DAY and need no class at all, but were
    // sharing the regular tab's `filterClass` guard — so with no class picked
    // (the normal way to view a day) the custom grid never refetched, and a
    // freshly imported day sat in the database invisible to the admin who had
    // just imported it.
    if (activeTab === "custom" || activeTab === "daily_view") {
      loadTimetable();
    } else if (activeTab === "regular" && filterClass) {
      loadTimetable();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, filterClass, filterBatch, filterDay, customDateKey]);

  /**
   * @param dateOverride Load this date instead of `customDateKey`.
   *
   * `setCustomDateKey(...)` does not take effect until the next render, so a
   * caller that sets the date and immediately refreshes — which is exactly what
   * finishing an import does — would otherwise re-fetch the date being left
   * behind, and the newly imported day would never appear.
   */
  const loadTimetable = async (dateOverride?: string) => {
    try {
      if (activeTab === "regular") {
        const params = new URLSearchParams({ classLevel: filterClass });
        if (filterBatch) {
          params.set("batch", filterBatch);
        }

        const [data, regularSchedules] = await Promise.all([
          apiFetch(`/schedule/timetable?${params.toString()}`),
          apiFetch(`/schedule?scheduleType=regular&${params.toString()}`),
        ]);

        const regularData = data as {
          grid?: Record<string, Record<string, Schedule>>;
          timeSlots?: TimeSlot[];
          scheduleTimeSlots?: TimeSlot[];
        };

        setTimetableGrid(regularData.grid || {});

        // scheduleTimeSlots = actual slots used by schedules in the grid (from backend)
        // Also derive from the list endpoint as a fallback
        const scheduleSlots = Array.isArray(regularSchedules)
          ? (regularSchedules as Schedule[])
              .filter((s) => s.startTimeSlot && s.endTimeSlot)
              .map((s) => buildTimeSlot(s.startTimeSlot, s.endTimeSlot))
          : [];

        // Always include occupied slots so classes are never hidden by view filter
        setDynamicTimeSlots(
          mergeTimeSlotCollections(
            Array.isArray(regularData.timeSlots) ? regularData.timeSlots : [],
            Array.isArray(regularData.scheduleTimeSlots) ? regularData.scheduleTimeSlots : [],
            scheduleSlots
          )
        );
      } else if (activeTab === "custom") {
        const dateStr = dateOverride || customDateKey;
        const [schedules, status] = await Promise.all([
          apiFetch(`/schedule?scheduleType=custom&startDate=${dateStr}&endDate=${dateStr}`),
          // Drafts are for those who can publish them; the API refuses others.
          canEditClasses
            ? readDayStatus(dateStr, apiFetch).then(
                (day) => ({ dateKey: dateStr, day, failed: false }),
                () => ({ dateKey: dateStr, day: null, failed: true })
              )
            : null,
        ]);
        setDayStatus(status && { ...status, classes: Array.isArray(schedules) ? schedules.length : 0 });
        
        const grid: Record<string, Record<string, Record<string, Schedule>>> = {};
        if (Array.isArray(schedules)) {
          schedules.forEach((s: Schedule) => {
             // The row's IST day: `dateKey`, or the IST day its `date` falls on.
             if ((s.dateKey || dateKeyOf(s.date)) === dateStr) {
                const scheduleBatches = getScheduleBatches(s);
                const targetBatches = scheduleBatches.length > 0 ? scheduleBatches : [""];
                if (!grid[s.classLevel]) grid[s.classLevel] = {};
                targetBatches.forEach((batchName) => {
                  if (!grid[s.classLevel][batchName]) grid[s.classLevel][batchName] = {};
                  grid[s.classLevel][batchName][s.startTimeSlot] = s;
                });
             }
          });

          const customSlots = (schedules as Schedule[])
            .filter((s) => s.startTimeSlot && s.endTimeSlot)
            .map((s) => buildTimeSlot(s.startTimeSlot, s.endTimeSlot));
          setDynamicTimeSlots(mergeTimeSlotCollections(customSlots));
          setDayStarts(customSlots.map((slot) => slot.start));
        } else {
          setDynamicTimeSlots([]);
          setDayStarts([]);
        }
        setTimetableGrid(grid);
      } else if (activeTab === "daily_view") {
        const dateStr = dateOverride || customDateKey;
        const answer = readDay(await apiFetch(`/schedule/institute-view?with=day&date=${dateStr}`));
        const schedules = answer.classes as unknown as Schedule[];
        setViewedDay(answer.day);
        
        const grid: Record<string, Record<string, Record<string, Schedule>>> = {};
        if (Array.isArray(schedules)) {
          schedules.forEach((s: Schedule) => {
             // For daily view, we might include both regular (mapped to this day) and custom
             // The backend handles the mapping. We just need to place them in the grid.
             const scheduleBatches = getScheduleBatches(s);
             const targetBatches = scheduleBatches.length > 0 ? scheduleBatches : [""];
             if (!grid[s.classLevel]) grid[s.classLevel] = {};
             targetBatches.forEach((batchName) => {
               if (!grid[s.classLevel][batchName]) grid[s.classLevel][batchName] = {};
               grid[s.classLevel][batchName][s.startTimeSlot] = s;
             });
          });

          const dailySlots = schedules
            .filter((s) => s.startTimeSlot && s.endTimeSlot)
            .map((s) => buildTimeSlot(s.startTimeSlot, s.endTimeSlot));
          setDynamicTimeSlots(mergeTimeSlotCollections(dailySlots));
          setDayStarts(dailySlots.map((slot) => slot.start));
        } else {
          setDynamicTimeSlots([]);
          setDayStarts([]);
        }
        setTimetableGrid(grid);
      }
    } catch (error) {
      console.error("Failed to load timetable:", error);
      setTimetableGrid({});
      setDynamicTimeSlots([]);
      setDayStarts([]);
    }
  };

  /**
   * Show a day as it is now. The date is passed on as well as set, because the
   * state change lands on the next render and this refresh happens now.
   */
  const showDay = (dateKey: string) => {
    setCustomDateKey(dateKey);
    loadTimetable(dateKey);
  };

  const loadSchedules = async () => {
    try {
      const query = activeTab === "custom" ? "?scheduleType=custom" : "";
      const data = await apiFetch(`/schedule${query}`);
      setSchedules(Array.isArray(data) ? data : []);
    } catch {
      console.error("Failed to load schedules");
      setSchedules([]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    const startMinutes = parseHHMMToMinutes(formData.startTimeSlot);
    const endMinutes = parseHHMMToMinutes(formData.endTimeSlot);

    if (!Number.isFinite(startMinutes) || !Number.isFinite(endMinutes)) {
      setFormError("Please enter a valid time slot.");
      return;
    }

    if (endMinutes <= startMinutes) {
      setFormError("End time must be later than start time.");
      return;
    }

    const availableBatches = getAvailableBatches(formData.classLevel);
    const normalizedBatches =
      availableBatches.length === 0
        ? []
        : Array.from(
            new Set(formData.batches.map((b) => b.trim()).filter(Boolean))
          );

    if (availableBatches.length > 0 && normalizedBatches.length === 0) {
      setFormError("Please select at least one batch.");
      return;
    }

    // `students`, not the form's `selectedStudents` (lib/schedule/schedulePayload.ts).
    const payload = schedulePayload(formData, {
      batches: normalizedBatches,
      endTimeSlot:
        formData.scheduleType === "regular" && !allowCustomRegularTime
          ? visibleTimeSlots.find((t) => t.start === formData.startTimeSlot)?.end
          : undefined,
    });

    const save = (body: object) =>
      editingSchedule
        ? apiFetch(`/schedule/${editingSchedule._id}`, { method: "PUT", body: JSON.stringify(body) })
        : apiFetch("/schedule", { method: "POST", body: JSON.stringify(body) });

    setSubmitting(true);
    try {
      try {
        await save(payload);
      } catch (error) {
        // One teacher in one room with batches of different classes is not a
        // clash: the server asks for a yes (409 CONFIRMATION_NEEDED), then saves.
        const asked = confirmationsOf(error);
        if (!asked.length) throw error;
        if (!confirm(confirmQuestion(asked))) {
          setFormError(asked.map(({ message }) => message).join(" "));
          return;
        }
        await save({ ...payload, confirmed: asked.map(({ rule }) => rule) });
      }
      if (editingSchedule) {
        toast.success("Schedule updated successfully");
      } else {
        toast.success(
          formData.scheduleType === "regular"
            ? "Regular class added to timetable"
            : "Custom class scheduled"
        );
      }

      setIsModalOpen(false);
      setEditingSchedule(null);
      setAllowCustomRegularTime(false);
      setFormError("");
      resetForm();
      loadTimetable();
      loadSchedules();
    } catch (error) {
      setFormError((error as Error).message || "Failed to save schedule. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const [clearingDay, setClearingDay] = useState(false);

  /**
   * Remove every custom class on the displayed date — WITHOUT notifying anyone.
   *
   * A day is usually cleared because it was entered wrongly (a bad photo
   * import, a duplicated day). Deleting the sessions one by one would fire a
   * "Class Cancelled" push at every affected student for each row, about
   * classes that were never really theirs. The endpoint sends none, which is
   * the reason it exists rather than this looping over DELETE /:id.
   *
   * The date is published without classes, so the weekly timetable does not
   * show on it either. The weekly slots themselves are untouched — one bad
   * Tuesday must not cancel every future Tuesday — and the version before can
   * be restored.
   */
  const handleClearDay = async () => {
    const dateStr = customDateKey;
    const dateLabel = formatDateKey(customDateKey, "en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    if (dayStatus?.dateKey !== dateStr) {
      // What would be cleared is not known, so it cannot be asked about.
      toast("This date's classes have not loaded yet. Try again in a moment.");
      return;
    }
    const question = clearDayQuestion(dayStatus.day, dayStatus.classes, dateLabel);
    if (!question) {
      toast("There are no classes on this date already.");
      return;
    }
    if (!confirm(question)) return;

    setClearingDay(true);
    try {
      const result = (await apiFetch(`/schedule/date/${dateStr}`, { method: "DELETE" })) as {
        cleared?: number;
      };
      toast.success(
        `Cleared ${result?.cleared ?? 0} class${result?.cleared === 1 ? "" : "es"} — no notifications sent`
      );
      await loadTimetable(dateStr);
      await loadSchedules();
    } catch (error) {
      toast.error((error as Error).message || "Failed to clear the day");
    } finally {
      setClearingDay(false);
    }
  };

  const [unpublishing, setUnpublishing] = useState(false);

  /**
   * Take the displayed date back: its daily classes are switched off, the weekly
   * timetable shows on it again, and everyone who was told about it hears that
   * it was withdrawn. Unlike Clear Day this tells people, and publishing the
   * date again later is a first publish. The versions are kept.
   */
  const handleUnpublish = async () => {
    const dateStr = customDateKey;
    const dateLabel = formatDateKey(customDateKey, "en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    if (dayStatus?.dateKey !== dateStr) {
      toast("This date's classes have not loaded yet. Try again in a moment.");
      return;
    }
    const question = unpublishQuestion(dayStatus.day, dayStatus.classes, dateLabel);
    if (!question) {
      toast("This date is not published.");
      return;
    }
    if (!confirm(question)) return;

    setUnpublishing(true);
    try {
      const result = (await apiFetch(dayPath(dateStr, "/unpublish"), {
        method: "POST",
        // The version the admin was looking at: refused if someone changed the date since.
        body: JSON.stringify(dayStatus.day ? { fromVersion: dayStatus.day.publishedVersion } : {}),
      })) as DayPublished;
      toast.success(`Unpublished. ${unpublishedSentence(result)}`);
    } catch (error) {
      toast.error((error as Error).message || "Failed to unpublish the date");
      // DAY_CHANGED, NOT_PUBLISHED: what is shown is out of date.
      if (!refusalCode(error)) return;
    } finally {
      setUnpublishing(false);
    }
    await loadTimetable(dateStr);
    await loadSchedules();
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this schedule? This cannot be undone.")) return;
    try {
      await apiFetch(`/schedule/${id}`, { method: "DELETE" });
      toast.success("Schedule deleted");
      setIsModalOpen(false);
      setEditingSchedule(null);
      setFormError("");
      resetForm();
      loadTimetable();
      loadSchedules();
    } catch (error) {
      toast.error((error as Error).message || "Failed to delete schedule");
    }
  };

  const fetchTeachersOnLeave = async (date: string) => {
    try {

      const token = localStorage.getItem("accessToken");
      
      if (!token) {
        console.error("No access token found");
        setTeachersOnLeave([]);
        return;
      }

      console.log("Fetching teachers on leave for date:", date);

      // ── Through the shared client ────────────────────────────────────────
      // This used `process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"`
      // — a SECOND environment variable nothing else in this application sets,
      // with a hardcoded port as its fallback. Every deployment whose API is
      // not on localhost:5000 logged an error here and showed nobody on leave.
      //
      // It also bypassed `apiFetch`, which is what attaches the Authorization
      // header and the pre-authentication `X-Org-Id` routing hint. A raw fetch
      // is a request that leaves this app not knowing which organization it
      // belongs to.
      const leaves = (await apiFetch("/leaves?status=approved")) as LeaveRecord[];

      // Teachers whose approved leave overlaps the selected date, compared as
      // IST days ("YYYY-MM-DD" strings compare in date order).
      const teacherIds = (Array.isArray(leaves) ? leaves : [])
        .filter((leave) => {
          const leaveStart = dateKeyOf(leave.startDate);
          const leaveEnd = dateKeyOf(leave.endDate);
          return !!leaveStart && !!leaveEnd && date >= leaveStart && date <= leaveEnd;
        })
        .map((leave) => leave.teacherId)
        .filter(Boolean);

      setTeachersOnLeave(teacherIds);
    } catch (error) {
      console.error("Error fetching teachers on leave:", error);
      setTeachersOnLeave([]);
    }
  };

  /** On approved leave that day. Leave rows hold the teacher's _id or firebaseUid. */
  const isTeacherOnLeave = (teacherId: string) => {
    const uid = teachers.find((t) => t.id === teacherId)?.firebaseUid;
    return teachersOnLeave.includes(teacherId) || Boolean(uid && teachersOnLeave.includes(uid));
  };

  const openEditModal = (schedule: Schedule) => {
    if (schedule.scheduleType === "regular") {
      const matchingSlot = visibleTimeSlots.find((slot) => slot.start === schedule.startTimeSlot);
      setAllowCustomRegularTime(!matchingSlot || matchingSlot.end !== schedule.endTimeSlot);
    } else {
      setAllowCustomRegularTime(false);
    }

    setFormError("");
    setEditingSchedule(schedule);
    setFormData({
      title: schedule.title,
      scheduleType: schedule.scheduleType,
      type: schedule.type,
      dayOfWeek: schedule.dayOfWeek || 1,
      startTimeSlot: schedule.startTimeSlot,
      endTimeSlot: schedule.endTimeSlot,
      date: schedule.dateKey || dateKeyOf(schedule.date) || "",
      subject: schedule.subject,
      classLevel: schedule.classLevel,
      batch: schedule.batch,
      batches: getScheduleBatches(schedule),
      roomNumber: schedule.roomNumber ?? null,
      teacherId: schedule.teacherId || "",
      coTeachers: schedule.coTeachers || [],
      notes: schedule.notes || "",
      selectedStudents: schedule.students || [],
    });
    setIsModalOpen(true);
    
    // Fetch teachers on leave for the schedule date
    const scheduleDateKey = schedule.dateKey || dateKeyOf(schedule.date);
    if (scheduleDateKey) {
      fetchTeachersOnLeave(scheduleDateKey);
    } else if (schedule.dayOfWeek !== undefined) {
      // For regular schedule, check current week (IST)
      const today = todayKey();
      fetchTeachersOnLeave(addDays(today, schedule.dayOfWeek - weekdayOf(today)));
    }
  };

  const openCellModal = (dayOfWeek: number, timeSlot: string, customDate?: string, classLevel?: string, batch?: string) => {
    if (!canEditClasses) return;
    // Determine existing schedule based on mode
    let existingSchedule: Schedule | undefined = undefined;
    if (activeTab === 'regular') {
       const regGrid = timetableGrid as Record<string, Record<string, Schedule>>;
       existingSchedule = regGrid[dayOfWeek]?.[timeSlot];
    } else {
       // For Custom, grid is [classLevel][batch][timeSlot]
       if (classLevel && batch !== undefined) {
         const customGrid = timetableGrid as Record<string, Record<string, Record<string, Schedule>>>;
         existingSchedule = customGrid[classLevel]?.[batch]?.[timeSlot];
       }
    }

    if (existingSchedule) {
      openEditModal(existingSchedule);
    } else {
      const resolvedClassLevel = classLevel ?? filterClass;
      const resolvedBatch = batch !== undefined ? batch : filterBatch;
      resetForm();
      setFormData((prev) => ({
        ...prev,
        scheduleType: activeTab === "custom" ? "custom" : "regular",
        dayOfWeek: activeTab === "regular" ? dayOfWeek : 1,
        date: customDate || "",
        startTimeSlot: timeSlot,
        endTimeSlot: getDefaultEndTime(timeSlot),
        classLevel: resolvedClassLevel,
        batch: resolvedBatch,
        batches: resolvedBatch ? [resolvedBatch] : [],
      }));

      setAllowCustomRegularTime(false);
      setFormError("");
      setIsModalOpen(true);
      // Fetch teachers on leave for this date
      if (customDate) {
        fetchTeachersOnLeave(customDate);
      } else if (activeTab === "regular") {
        // For regular schedule, check current week (IST)
        const today = todayKey();
        fetchTeachersOnLeave(addDays(today, dayOfWeek - weekdayOf(today)));
      }
    }
  };


  const resetForm = () => {
    setAllowCustomRegularTime(false);
    setFormData({
      title: "",
      scheduleType: activeTab === "custom" ? "custom" : "regular",
      type: "class",
      dayOfWeek: 1,
      startTimeSlot: visibleTimeSlots[0]?.start || "",
      endTimeSlot: visibleTimeSlots[0]?.end || "",
      date: "",
      subject: "",
      classLevel: filterClass,
      batch: filterBatch,
      batches: filterBatch ? [filterBatch] : [],
      roomNumber: defaultRoomNumber,
      teacherId: "",
      coTeachers: [],
      notes: "",
      selectedStudents: [],
    });
  };

  const getAvailableBatches = (classLevel: string) => {
    return batches.filter((batch) => batch.classLevels.includes(classLevel));
  };

  const handleClassChange = (newClass: string) => {
    setFilterClass(newClass);
    const available = getAvailableBatches(newClass);
    if (available.length === 0) {
      setFilterBatch("");
      return;
    }

    if (!available.find((b) => b.name === filterBatch)) {
      setFilterBatch(available[0].name);
    }
  };

  const exportToExcel = async () => {
    try {
      const ExcelJS = (await import("exceljs")).default;
      const { saveAs } = await import("file-saver");

      const wb = new ExcelJS.Workbook();
      wb.creator = instituteName;
      wb.created = new Date();

      // ── Shared color system ──────────────────────────────────────────────────
      const C_NAVY        = "FF0F172A"; // Deep navy – primary brand
      const C_NAVY_MID    = "FF1E293B";
      const C_EMERALD     = "FF059669";
      const C_EMERALD_BRT = "FF10B981";
      const C_MINT        = "FFD1FAE5";
      const C_WHITE       = "FFFFFFFF";
      const C_OFF_WHITE   = "FFF8FAFC";
      const C_GRAY_LIGHT  = "FFF1F5F9";
      const C_GRAY_MID    = "FFE2E8F0";
      const C_GRAY_DARK   = "FFCBD5E1";
      const C_TEXT_MED    = "FF475569";
      const C_TEXT_LIGHT  = "FF94A3B8";
      const C_GOLD        = "FFFBBF24";
      const C_AMBER       = "FFD97706";

      // Legacy aliases used by regular-schedule branch
      const C_BRAND       = C_NAVY;
      const C_BRAND_MID   = C_EMERALD;
      const C_BRAND_LITE  = C_MINT;
      const C_GRAY_BG     = C_OFF_WHITE;
      const C_TEXT_DARK   = C_NAVY_MID;
      const C_BORDER      = C_GRAY_MID;
      const C_BORDER_MID  = C_GRAY_DARK;

      // ── Per-class palette (6 distinct professional colors) ────────────────────
      type Cp = { dark: string; mid: string; light: string; pale: string };
      const CP: Record<string, Cp> = {
        "7":  { dark: "FF1E40AF", mid: "FF3B82F6", light: "FF93C5FD", pale: "FFEFF6FF" }, // Cobalt
        "8":  { dark: "FF4C1D95", mid: "FF8B5CF6", light: "FFC4B5FD", pale: "FFF5F3FF" }, // Violet
        "9":  { dark: "FF064E3B", mid: "FF059669", light: "FF6EE7B7", pale: "FFF0FDF4" }, // Emerald
        "10": { dark: "FF92400E", mid: "FFF59E0B", light: "FFFCD34D", pale: "FFFEF9C3" }, // Amber
        "11": { dark: "FF9D174D", mid: "FFEC4899", light: "FFF9A8D4", pale: "FFFDF2F8" }, // Pink
        "12": { dark: "FF134E4A", mid: "FF14B8A6", light: "FF5EEAD4", pale: "FFF0FDFA" }, // Teal
      };

      // ── Per-day color bands (Regular schedule) ──────────────────────────────
      const DAY_COLORS: Record<number, { bg: string; accent: string; hdr: string }> = {
        1: { hdr: "FFBFDBFE", bg: "FFDBEAFE", accent: "FF1D4ED8" }, // Mon – Blue
        2: { hdr: "FFDDD6FE", bg: "FFEDE9FE", accent: "FF6D28D9" }, // Tue – Purple
        3: { hdr: "FFA7F3D0", bg: "FFD1FAE5", accent: "FF059669" }, // Wed – Green
        4: { hdr: "FFFDE68A", bg: "FFFEF3C7", accent: "FFB45309" }, // Thu – Amber
        5: { hdr: "FFFBCFE8", bg: "FFFCE7F3", accent: "FFBE185D" }, // Fri – Pink
        6: { hdr: "FFA5F3FC", bg: "FFCFFAFE", accent: "FF0E7490" }, // Sat – Cyan
      };

      // ── Per-class color palettes (Custom / Daily view) ───────────────────────
      const CLASS_COLORS: Record<string, { hdr: string; cellBg: string; accent: string }> = {
        "7":  { hdr: "FF93C5FD", cellBg: "FFEFF6FF", accent: "FF1D4ED8" }, // Blue
        "8":  { hdr: "FFC4B5FD", cellBg: "FFF5F3FF", accent: "FF6D28D9" }, // Purple
        "9":  { hdr: "FF6EE7B7", cellBg: "FFF0FDF4", accent: "FF065F46" }, // Green
        "10": { hdr: "FFFBBF24", cellBg: "FFFEFCE8", accent: "FFB45309" }, // Amber
        "11": { hdr: "FFF9A8D4", cellBg: "FFFFF1F2", accent: "FFBE185D" }, // Pink
        "12": { hdr: "FF67E8F9", cellBg: "FFF0FDFF", accent: "FF0E7490" }, // Cyan
      };

      type XBorders = import("exceljs").Borders;
      type XFill    = import("exceljs").Fill;

      const solidFill = (argb: string): XFill =>
        ({ type: "pattern", pattern: "solid", fgColor: { argb } } as XFill);

      const thinBorder = (argb = C_BORDER): Partial<XBorders> => ({
        top: { style: "thin", color: { argb } }, left: { style: "thin", color: { argb } },
        bottom: { style: "thin", color: { argb } }, right: { style: "thin", color: { argb } },
      });

      const mediumBorder = (argb = C_BORDER_MID): Partial<XBorders> => ({
        top: { style: "medium", color: { argb } }, left: { style: "medium", color: { argb } },
        bottom: { style: "medium", color: { argb } }, right: { style: "medium", color: { argb } },
      });

      // ── Helper: add a full-width merged title row ────────────────────────────
      const addBanner = (
        ws: import("exceljs").Worksheet,
        text: string,
        rowIdx: number,
        height: number,
        opts: { size: number; bold?: boolean; italic?: boolean; fill: string; color?: string }
      ) => {
        ws.addRow([text]);
        ws.mergeCells(rowIdx, 1, rowIdx, ws.columnCount || 1);
        const cell = ws.getCell(rowIdx, 1);
        cell.font      = { bold: opts.bold, italic: opts.italic, size: opts.size, color: { argb: opts.color ?? C_WHITE }, name: "Calibri" };
        cell.fill      = solidFill(opts.fill);
        cell.alignment = { horizontal: "center", vertical: "middle" };
        ws.getRow(rowIdx).height = height;
      };

      // ── Helper: footer row ───────────────────────────────────────────────────
      const addFooter = (ws: import("exceljs").Worksheet, rowIdx: number) => {
        ws.addRow([`© ${instituteName}  |  Confidential — For Internal Use Only  |  ${new Date().toLocaleDateString("en-IN")}`]);
        ws.mergeCells(rowIdx, 1, rowIdx, ws.columnCount || 1);
        const cell = ws.getCell(rowIdx, 1);
        cell.font      = { italic: true, size: 8, color: { argb: C_TEXT_LIGHT }, name: "Calibri" };
        cell.fill      = solidFill(C_GRAY_BG);
        cell.alignment = { horizontal: "center", vertical: "middle" };
        ws.getRow(rowIdx).height = 20;
      };

      if (activeTab === "regular") {
        // ════════════════════════════════════════════════════════════════════════
        // REGULAR SCHEDULE – Weekly Timetable (days as rows, time slots as cols)
        // ════════════════════════════════════════════════════════════════════════
        const ws = wb.addWorksheet("Weekly Timetable", {
          pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1 },
          views: [{ state: "frozen", xSplit: 1, ySplit: 5 }],
        });

        const regGrid = timetableGrid as Record<string, Record<string, Schedule>>;
        const DAYS_WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
        const numCols   = visibleTimeSlots.length + 1;

        // Set column widths before we start adding rows (so mergeCells uses correct count)
        ws.getColumn(1).width = 14;
        visibleTimeSlots.forEach((_, i) => { ws.getColumn(i + 2).width = 26; });

        // ── Banner rows ──────────────────────────────────────────────────────────
        addBanner(ws, instituteName.toUpperCase(), 1, 52, { size: 22, bold: true, fill: C_BRAND });
        addBanner(ws, "WEEKLY CLASS TIMETABLE", 2, 30, { size: 14, bold: true, fill: C_BRAND_MID });
        const filterLabel = `Class ${filterClass}${filterBatch ? "  |  Batch: " + filterBatch : ""}  |  Generated: ${new Date().toLocaleDateString("en-IN", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}`;
        addBanner(ws, filterLabel, 3, 22, { size: 9, italic: true, fill: C_BRAND, color: C_BRAND_LITE });

        // Spacer
        ws.addRow([]);
        ws.getRow(4).height = 8;

        // ── Column header row (time slots) ────────────────────────────────────────
        const hdrRow = ws.addRow(["DAY / TIME", ...visibleTimeSlots.map((s) => s.label)]);
        hdrRow.height = 42;
        hdrRow.eachCell({ includeEmpty: true }, (cell, col) => {
          cell.font      = { bold: true, size: 9, color: { argb: C_BRAND }, name: "Calibri" };
          cell.fill      = solidFill(C_BRAND_LITE);
          cell.alignment = { horizontal: col === 1 ? "left" : "center", vertical: "middle", wrapText: true };
          cell.border    = mediumBorder(C_BRAND_MID);
        });

        // ── Day data rows ─────────────────────────────────────────────────────────
        DAYS_WEEK.forEach((day, idx) => {
          const dayIndex = idx + 1;
          const dc = DAY_COLORS[dayIndex];
          const dataRow = ws.addRow([day, ...visibleTimeSlots.map(() => "")]);
          dataRow.height = 68;

          dataRow.eachCell({ includeEmpty: true }, (cell, col) => {
            if (col === 1) {
              // Day label cell
              cell.font      = { bold: true, size: 11, color: { argb: dc.accent }, name: "Calibri" };
              cell.fill      = solidFill(dc.hdr);
              cell.alignment = { horizontal: "center", vertical: "middle" };
              cell.border    = mediumBorder(dc.accent);
            } else {
              const slotStart = visibleTimeSlots[col - 2]?.start;
              const sch = regGrid[dayIndex]?.[slotStart];
              if (sch) {
                cell.value = {
                  richText: [
                    { text: exportTitle(sch) + "\n",                          font: { bold: true, size: 11, color: { argb: dc.accent } } },
                    { text: (teachersLabel(sch) || "Teacher TBA") + "\n", font: { size: 9, italic: true, color: { argb: C_TEXT_MED } } },
                    { text: roomName(scheduleRooms, sch.roomNumber),     font: { size: 9, bold: true, color: { argb: C_TEXT_LIGHT } } },
                    ...(ownTime(sch) ? [{ text: "\n" + ownTime(sch), font: { size: 9, color: { argb: C_TEXT_MED } } }] : []),
                    ...(sch.notes ? [{ text: "\n" + sch.notes,           font: { size: 9, color: { argb: C_TEXT_MED } } }] : []),
                  ],
                };
                cell.fill      = solidFill(dc.bg);
                cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
                cell.border    = {
                  top:    { style: "thin",   color: { argb: dc.accent } },
                  left:   { style: "medium", color: { argb: dc.accent } },
                  bottom: { style: "thin",   color: { argb: dc.accent } },
                  right:  { style: "thin",   color: { argb: C_BORDER } },
                };
              } else {
                cell.value     = "";
                cell.fill      = solidFill(idx % 2 === 0 ? C_WHITE : C_GRAY_BG);
                cell.alignment = { horizontal: "center", vertical: "middle" };
                cell.border    = thinBorder();
              }
            }
          });
        });

        // Footer
        addFooter(ws, DAYS_WEEK.length + 6);

        const buf  = await wb.xlsx.writeBuffer();
        const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
        saveAs(blob, `Timetable_Class${filterClass}${filterBatch ? "_" + filterBatch.replace(/\s+/g, "_") : ""}.xlsx`);

      } else if (activeTab === "daily_view") {
        // ════════════════════════════════════════════════════════════════════════
        // PREMIUM DAILY SCHEDULE — 3-sheet workbook
        //   Sheet 1 : Cover  (branding + KPIs + class legend)
        //   Sheet 2 : Daily Schedule matrix  (class × time slot)
        //   Sheet 3 : Teacher Duty Chart  (teacher × time slot)
        // ════════════════════════════════════════════════════════════════════════
        const grid    = timetableGrid as Record<string, Record<string, Record<string, Schedule>>>;
        const dateStr = customDateKey;
        const dateLbl = formatDateKey(customDateKey, "en-IN", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
        const numCols = visibleTimeSlots.length + 1;

        // Flatten all schedules for KPIs and teacher chart
        type RichSch = Schedule & { _cl: string; _bn: string };
        const allSchs: RichSch[] = [];
        CLASS_LEVELS.forEach(cl => {
          Object.entries(grid[cl] || {}).forEach(([bn, slotMap]) => {
            Object.values(slotMap).forEach(sch => {
              if (!allSchs.some(s => s._id === sch._id && s._cl === cl && s._bn === bn))
                allSchs.push({ ...sch, _cl: cl, _bn: bn });
            });
          });
        });
        const kpiClasses  = allSchs.length;
        const kpiTeachers = new Set(allSchs.flatMap(namesOfTeachers)).size;
        const kpiRooms    = new Set(allSchs.map(s => s.roomNumber).filter(Boolean)).size;
        const kpiBatches  = new Set(allSchs.map(s => `${s._cl}|${s._bn}`)).size;

        // ── Helper: fill every cell in a row with a background colour ──────────
        const paintRow = (wsp: import("exceljs").Worksheet, r: number, argb: string, h: number, nc: number) => {
          wsp.getRow(r).height = h;
          for (let c = 1; c <= nc; c++) wsp.getCell(r, c).fill = solidFill(argb);
        };

        // ── Helper: merge + style a single region ──────────────────────────────
        type MscOpts = { size: number; bold?: boolean; italic?: boolean; color?: string; fill?: string; halign?: import("exceljs").Alignment["horizontal"]; indent?: number; border?: Partial<import("exceljs").Borders> };
        const msc = (wsp: import("exceljs").Worksheet, r1: number, c1: number, r2: number, c2: number, value: string, o: MscOpts) => {
          wsp.mergeCells(r1, c1, r2, c2);
          const cell = wsp.getCell(r1, c1);
          cell.value     = value;
          cell.font      = { name: "Calibri", bold: o.bold, italic: o.italic, size: o.size, color: { argb: o.color ?? C_WHITE } };
          cell.fill      = solidFill(o.fill ?? C_NAVY);
          cell.alignment = { horizontal: o.halign ?? "center", vertical: "middle", wrapText: true, indent: o.indent };
          if (o.border) cell.border = o.border;
        };

        // ════════════════
        // SHEET 1 – COVER
        // ════════════════
        const COV_COLS = 8;
        const cov = wb.addWorksheet("Cover", {
          pageSetup: { orientation: "portrait" },
          views: [{ showGridLines: false }],
        });
        for (let c = 1; c <= COV_COLS; c++) cov.getColumn(c).width = 14;

        // Rows 1–12: deep-navy brand header block
        for (let r = 1; r <= 12; r++) paintRow(cov, r, C_NAVY, r === 1 || r === 12 ? 10 : 28, COV_COLS);
        msc(cov, 2, 1, 7, COV_COLS, instituteName.toUpperCase(), { size: 30, bold: true });
        msc(cov, 8, 1, 10, COV_COLS, "Excellence in Education  ·  Institute Management System",
          { size: 11, italic: true, color: C_MINT });
        // Emerald accent row 11
        cov.mergeCells(11, 1, 11, COV_COLS); cov.getCell(11, 1).fill = solidFill(C_EMERALD); cov.getRow(11).height = 5;

        // Spacer row 13
        cov.getRow(13).height = 20;

        // Document title rows 14–15
        msc(cov, 14, 1, 15, COV_COLS, "INSTITUTE DAILY SCHEDULE",
          { size: 22, bold: true, color: C_NAVY, fill: C_WHITE });
        cov.getRow(14).height = 36; cov.getRow(15).height = 36;

        // Date rows 16–17
        msc(cov, 16, 1, 17, COV_COLS, dateLbl.toUpperCase(),
          { size: 13, bold: true, color: C_EMERALD, fill: C_WHITE });
        cov.getRow(16).height = 28; cov.getRow(17).height = 8;

        // Gold divider row 18
        cov.mergeCells(18, 1, 18, COV_COLS); cov.getCell(18, 1).fill = solidFill(C_GOLD); cov.getRow(18).height = 4;
        cov.getRow(19).height = 16;

        // DAILY SUMMARY heading row 20
        msc(cov, 20, 1, 20, COV_COLS, "DAILY SUMMARY", { size: 10, bold: true, color: C_TEXT_MED, fill: C_WHITE });
        cov.getRow(20).height = 22; cov.getRow(21).height = 8;

        // 4 KPI cards (2 cols each, 8 total)
        const kpis = [
          { label: "TOTAL CLASSES",    value: String(kpiClasses),  cp: CP["9"]  },
          { label: "TEACHERS ON DUTY", value: String(kpiTeachers), cp: CP["7"]  },
          { label: "ROOMS IN USE",     value: String(kpiRooms),    cp: CP["10"] },
          { label: "ACTIVE BATCHES",   value: String(kpiBatches),  cp: CP["11"] },
        ];
        kpis.forEach(({ label, value, cp }, i) => {
          const c1 = i * 2 + 1, c2 = c1 + 1;
          cov.mergeCells(22, c1, 24, c2);
          const vCell = cov.getCell(22, c1);
          vCell.value     = value;
          vCell.font      = { name: "Calibri", bold: true, size: 32, color: { argb: cp.dark } };
          vCell.fill      = solidFill(cp.pale);
          vCell.alignment = { horizontal: "center", vertical: "middle" };
          vCell.border    = mediumBorder(cp.mid);
          [22, 23, 24].forEach(r => { cov.getRow(r).height = 22; });
          cov.mergeCells(25, c1, 25, c2);
          const lCell = cov.getCell(25, c1);
          lCell.value     = label;
          lCell.font      = { name: "Calibri", bold: true, size: 8, color: { argb: C_WHITE } };
          lCell.fill      = solidFill(cp.dark);
          lCell.alignment = { horizontal: "center", vertical: "middle" };
          cov.getRow(25).height = 18;
        });

        cov.getRow(26).height = 24;
        msc(cov, 27, 1, 27, COV_COLS, "CLASS COLOR LEGEND", { size: 10, bold: true, color: C_TEXT_MED, fill: C_WHITE });
        cov.getRow(27).height = 22; cov.getRow(28).height = 6;

        // Legend: one row per class level
        CLASS_LEVELS.forEach((cl, i) => {
          const r = 29 + i;
          const cp = CP[cl] ?? CP["12"];
          cov.mergeCells(r, 1, r, 3);
          const sw = cov.getCell(r, 1);
          sw.value = `  CLASS ${cl}`; sw.font = { name: "Calibri", bold: true, size: 10, color: { argb: C_WHITE } };
          sw.fill = solidFill(cp.dark); sw.alignment = { vertical: "middle" };
          cov.mergeCells(r, 4, r, 5);
          const pc = cov.getCell(r, 4);
          pc.value = "Sample"; pc.font = { name: "Calibri", size: 9, color: { argb: cp.dark } };
          pc.fill = solidFill(cp.pale); pc.alignment = { horizontal: "center", vertical: "middle" }; pc.border = thinBorder(cp.light);
          cov.mergeCells(r, 6, r, COV_COLS);
          const dc = cov.getCell(r, 6);
          dc.value = `Standard Grade ${cl}`; dc.font = { name: "Calibri", size: 9, color: { argb: C_TEXT_MED } };
          dc.fill = solidFill(C_WHITE); dc.alignment = { vertical: "middle" };
          cov.getRow(r).height = 20;
        });

        // Footer row 36
        cov.mergeCells(36, 1, 36, COV_COLS);
        cov.getCell(36, 1).value     = `Generated on ${new Date().toLocaleDateString("en-IN", { dateStyle: "full" })}  ·  ${instituteName}  ·  Confidential`;
        cov.getCell(36, 1).font      = { name: "Calibri", italic: true, size: 8, color: { argb: C_TEXT_LIGHT } };
        cov.getCell(36, 1).fill      = solidFill(C_GRAY_LIGHT);
        cov.getCell(36, 1).alignment = { horizontal: "center", vertical: "middle" };
        cov.getRow(36).height = 22;

        // ═══════════════════════════════
        // SHEET 2 – DAILY SCHEDULE MATRIX
        // ═══════════════════════════════
        const ws = wb.addWorksheet("Daily Schedule", {
          pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, paperSize: 9 },
          views: [{ state: "frozen", xSplit: 1, ySplit: 6, showGridLines: false }],
        });
        ws.getColumn(1).width = 22;
        visibleTimeSlots.forEach((_, i) => { ws.getColumn(i + 2).width = 22; });

        paintRow(ws, 1, C_NAVY, 8, numCols);
        msc(ws, 2, 1, 3, numCols, instituteName.toUpperCase(), { size: 18, bold: true });
        ws.getRow(2).height = 30; ws.getRow(3).height = 30;
        msc(ws, 4, 1, 4, numCols, `INSTITUTE DAILY SCHEDULE  ·  ${dateLbl.toUpperCase()}`,
          { size: 10, bold: true, fill: C_EMERALD });
        ws.getRow(4).height = 22;
        paintRow(ws, 5, C_GOLD, 4, numCols);

        // Column header row 6
        const wsHdr = ws.addRow(["CLASS / BATCH", ...visibleTimeSlots.map(s => s.label)]);
        wsHdr.height = 44;
        wsHdr.eachCell({ includeEmpty: true }, (cell, col) => {
          cell.font      = { name: "Calibri", bold: true, size: 9, color: { argb: C_GOLD } };
          cell.fill      = solidFill(C_NAVY);
          cell.alignment = { horizontal: col === 1 ? "left" : "center", vertical: "middle", wrapText: true };
          cell.border    = { top:{style:"medium",color:{argb:C_EMERALD}}, left:{style:"thin",color:{argb:C_NAVY_MID}}, bottom:{style:"medium",color:{argb:C_EMERALD}}, right:{style:"thin",color:{argb:C_NAVY_MID}} };
        });

        const allRowsWs = CLASS_LEVELS.flatMap(cl => {
          const cls = batches.filter(b => b.classLevels.includes(cl));
          return cls.length === 0 ? [{ cl, bn: "" }] : cls.map(b => ({ cl, bn: b.name }));
        });

        let prevClWs = "";
        let wsR = 7;
        allRowsWs.forEach(({ cl, bn }) => {
          const isNew = cl !== prevClWs;
          prevClWs = cl;
          const cp = CP[cl] ?? CP["12"];

          // Thin coloured section-break strip before each new class group
          if (isNew) {
            for (let c = 1; c <= numCols; c++) ws.getCell(wsR, c).fill = solidFill(cp.mid);
            ws.getRow(wsR).height = 4; wsR++;
          }

          const label = `Class ${cl}${bn ? "  ·  " + bn : ""}`;
          const dr = ws.addRow([label, ...visibleTimeSlots.map(() => "")]);
          dr.height = 64;

          dr.eachCell({ includeEmpty: true }, (cell, col) => {
            if (col === 1) {
              cell.value     = label;
              cell.font      = { name: "Calibri", bold: true, size: 10, color: { argb: cp.dark } };
              cell.fill      = solidFill(cp.pale);
              cell.alignment = { horizontal: "left", vertical: "middle", wrapText: true, indent: 1 };
              cell.border    = { top:{style:"medium",color:{argb:cp.dark}}, left:{style:"thick",color:{argb:cp.mid}}, bottom:{style:"thin",color:{argb:cp.light}}, right:{style:"medium",color:{argb:cp.light}} };
            } else {
              const slotStart = visibleTimeSlots[col - 2]?.start;
              const sch = grid[cl]?.[bn]?.[slotStart];
              if (sch) {
                const isCust = sch.scheduleType === "custom";
                cell.value = {
                  richText: [
                    { text: exportTitle(sch) + "\n",               font: { name: "Calibri", bold: true, size: 11, color: { argb: isCust ? C_AMBER : cp.dark } } },
                    { text: (teachersLabel(sch) || "TBA") + "\n",font: { name: "Calibri", size: 9, italic: true, color: { argb: C_TEXT_MED } } },
                    { text: roomName(scheduleRooms, sch.roomNumber), font: { name: "Calibri", size: 9, bold: true, color: { argb: C_TEXT_LIGHT } } },
                    ...(ownTime(sch) ? [{ text: "\n" + ownTime(sch), font: { name: "Calibri", size: 9, color: { argb: C_TEXT_MED } } }] : []),
                    ...(sch.notes ? [{ text: "\n" + sch.notes, font: { name: "Calibri", size: 9, color: { argb: C_TEXT_MED } } }] : []),
                    ...(isCust ? [{ text: "\n★ Special", font: { name: "Calibri", size: 8, bold: true, color: { argb: C_AMBER } } }] : []),
                  ],
                };
                cell.fill      = solidFill(isCust ? "FFFFF7ED" : cp.pale);
                cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
                cell.border    = { top:{style:"thin",color:{argb:cp.light}}, left:{style:"thin",color:{argb:C_GRAY_MID}}, bottom:{style:"thin",color:{argb:cp.light}}, right:{style:"thin",color:{argb:C_GRAY_MID}} };
              } else {
                cell.fill   = solidFill(C_OFF_WHITE);
                cell.border = thinBorder(C_GRAY_MID);
              }
            }
          });
          wsR++;
          if (isNew) wsR++;
        });

        // Bottom strip + footer
        for (let c = 1; c <= numCols; c++) ws.getCell(wsR, c).fill = solidFill(C_EMERALD);
        ws.getRow(wsR).height = 4; wsR++;
        ws.mergeCells(wsR, 1, wsR, numCols);
        ws.getCell(wsR, 1).value     = `© ${instituteName}  ·  ${new Date().toLocaleDateString("en-IN", { dateStyle: "full" })}  ·  For Internal Use Only`;
        ws.getCell(wsR, 1).font      = { name: "Calibri", italic: true, size: 8, color: { argb: C_TEXT_LIGHT } };
        ws.getCell(wsR, 1).fill      = solidFill(C_GRAY_LIGHT);
        ws.getCell(wsR, 1).alignment = { horizontal: "center", vertical: "middle" };
        ws.getRow(wsR).height = 20;

        // ══════════════════════════════
        // SHEET 3 – TEACHER DUTY CHART
        // ══════════════════════════════
        const tWs = wb.addWorksheet("Teacher Schedule", {
          pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1 },
          views: [{ state: "frozen", xSplit: 1, ySplit: 5, showGridLines: false }],
        });
        tWs.getColumn(1).width = 24;
        visibleTimeSlots.forEach((_, i) => { tWs.getColumn(i + 2).width = 22; });
        const tNumCols = visibleTimeSlots.length + 1;

        // Build teacher → slots map
        type TeachEntry = { slot: string; subject: string; cl: string; who: string[]; room?: number | null; time: string };
        const classWithBatch = (cl: string, bn: string) => `Class ${cl}${bn ? ` · ${bn}` : ""}`;
        const teacherMap: Record<string, TeachEntry[]> = {};
        allSchs.forEach(s => {
          // A class with two teachers is on both their rows.
          const names = namesOfTeachers(s);
          (names.length ? names : ["Unassigned"]).forEach(t => {
            if (!teacherMap[t]) teacherMap[t] = [];
            // Batches taught together (one subject, one room) are one class here.
            const subject = exportTitle(s);
            const together = teacherMap[t].find((e) => e.slot === s.startTimeSlot && e.subject === subject && e.room === s.roomNumber);
            if (together) {
              const who = classWithBatch(s._cl, s._bn);
              if (!together.who.includes(who)) together.who.push(who);
            } else {
              teacherMap[t].push({ slot: s.startTimeSlot, subject, cl: s._cl, who: [classWithBatch(s._cl, s._bn)], room: s.roomNumber, time: ownTime(s) });
            }
          });
        });
        const teacherNames = Object.keys(teacherMap).sort();

        paintRow(tWs, 1, C_NAVY, 8, tNumCols);
        msc(tWs, 2, 1, 3, tNumCols, instituteName.toUpperCase(), { size: 18, bold: true });
        tWs.getRow(2).height = 30; tWs.getRow(3).height = 30;
        msc(tWs, 4, 1, 4, tNumCols, `TEACHER DUTY CHART  ·  ${dateLbl.toUpperCase()}`,
          { size: 10, bold: true, fill: C_EMERALD_BRT });
        tWs.getRow(4).height = 22;

        const tHdr = tWs.addRow(["TEACHER", ...visibleTimeSlots.map(s => s.label)]);
        tHdr.height = 42;
        tHdr.eachCell({ includeEmpty: true }, (cell) => {
          cell.font      = { name: "Calibri", bold: true, size: 9, color: { argb: C_GOLD } };
          cell.fill      = solidFill(C_NAVY);
          cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
          cell.border    = thinBorder(C_NAVY_MID);
        });
        tWs.getCell(5, 1).font = { name: "Calibri", bold: true, size: 10, color: { argb: C_GOLD } };

        teacherNames.forEach((teacher, idx) => {
          const rowBg = idx % 2 === 0 ? C_WHITE : C_GRAY_LIGHT;
          const row = tWs.addRow([teacher, ...visibleTimeSlots.map(() => "")]);
          row.height = 60 * Math.max(1, ...visibleTimeSlots.map((slot) => (teacherMap[teacher] ?? []).filter((e) => e.slot === slot.start).length));
          row.eachCell({ includeEmpty: true }, (cell, col) => {
            if (col === 1) {
              cell.value     = teacher;
              cell.font      = { name: "Calibri", bold: true, size: 10, color: { argb: C_NAVY } };
              cell.fill      = solidFill(rowBg);
              cell.alignment = { horizontal: "left", vertical: "middle", indent: 1 };
              cell.border    = { top:{style:"thin",color:{argb:C_GRAY_MID}}, left:{style:"thick",color:{argb:C_EMERALD}}, bottom:{style:"thin",color:{argb:C_GRAY_MID}}, right:{style:"medium",color:{argb:C_GRAY_DARK}} };
            } else {
              const slot = visibleTimeSlots[col - 2];
              // More than one only on the row of classes without a teacher.
              const entries = (teacherMap[teacher] ?? []).filter(e => e.slot === slot?.start);
              const entry = entries[0];
              if (entry) {
                const cp = CP[entry.cl] ?? CP["12"];
                cell.value = {
                  richText: entries.flatMap((e, i) => [
                    { text: (i ? "\n\n" : "") + e.subject + "\n",                      font: { name: "Calibri", bold: true, size: 11, color: { argb: cp.dark } } },
                    { text: e.who.join(" + ") + "\n",                                  font: { name: "Calibri", size: 9, color: { argb: C_TEXT_MED } } },
                    { text: roomName(scheduleRooms, e.room),                         font: { name: "Calibri", size: 9, bold: true, color: { argb: C_TEXT_LIGHT } } },
                    ...(e.time ? [{ text: "\n" + e.time,                               font: { name: "Calibri", size: 9, color: { argb: C_TEXT_MED } } }] : []),
                  ]),
                };
                cell.fill      = solidFill(cp.pale);
                cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
                cell.border    = { top:{style:"thin",color:{argb:cp.light}}, left:{style:"thin",color:{argb:C_GRAY_MID}}, bottom:{style:"thin",color:{argb:cp.light}}, right:{style:"thin",color:{argb:C_GRAY_MID}} };
              } else {
                cell.fill   = solidFill(rowBg);
                cell.border = thinBorder(C_GRAY_MID);
              }
            }
          });
        });

        const tFR = teacherNames.length + 6;
        tWs.mergeCells(tFR, 1, tFR, tNumCols);
        tWs.getCell(tFR, 1).value     = `© ${instituteName}  ·  Teacher Duty Chart  ·  ${dateStr}`;
        tWs.getCell(tFR, 1).font      = { name: "Calibri", italic: true, size: 8, color: { argb: C_TEXT_LIGHT } };
        tWs.getCell(tFR, 1).fill      = solidFill(C_GRAY_LIGHT);
        tWs.getCell(tFR, 1).alignment = { horizontal: "center", vertical: "middle" };
        tWs.getRow(tFR).height = 20;

        const bufDaily = await wb.xlsx.writeBuffer();
        saveAs(new Blob([bufDaily], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
          `DailySchedule_${dateStr}.xlsx`);

      } else {
        // ════════════════════════════════════════════════════════════════════════
        // CUSTOM SCHEDULE – enhanced single sheet
        // ════════════════════════════════════════════════════════════════════════
        const customGrid  = timetableGrid as Record<string, Record<string, Record<string, Schedule>>>;
        const custDateStr = customDateKey;
        const custDateLbl = formatDateKey(customDateKey, "en-IN", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
        const custNumCols = visibleTimeSlots.length + 1;

        const custWs = wb.addWorksheet("Custom Schedule", {
          pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1 },
          views: [{ state: "frozen", xSplit: 1, ySplit: 5 }],
        });
        custWs.getColumn(1).width = 22;
        visibleTimeSlots.forEach((_, i) => { custWs.getColumn(i + 2).width = 24; });

        addBanner(custWs, instituteName.toUpperCase(), 1, 52, { size: 22, bold: true, fill: C_BRAND });
        addBanner(custWs, "CUSTOM CLASS SCHEDULE", 2, 30, { size: 14, bold: true, fill: C_BRAND_MID });
        addBanner(custWs, custDateLbl, 3, 22, { size: 9, italic: true, fill: C_BRAND, color: C_BRAND_LITE });
        custWs.addRow([]); custWs.getRow(4).height = 8;

        const custHdr = custWs.addRow(["CLASS / BATCH", ...visibleTimeSlots.map(s => s.label)]);
        custHdr.height = 42;
        custHdr.eachCell({ includeEmpty: true }, (cell, col) => {
          cell.font      = { bold: true, size: 9, color: { argb: C_BRAND }, name: "Calibri" };
          cell.fill      = solidFill(C_BRAND_LITE);
          cell.alignment = { horizontal: col === 1 ? "left" : "center", vertical: "middle", wrapText: true };
          cell.border    = mediumBorder(C_BRAND_MID);
        });

        const custAllRows = CLASS_LEVELS.flatMap(cl => {
          const cls = batches.filter(b => b.classLevels.includes(cl));
          return cls.length === 0 ? [{ cl, bn: "" }] : cls.map(b => ({ cl, bn: b.name }));
        });

        let prevClCust = "";
        custAllRows.forEach(({ cl, bn }, rowIndex) => {
          const isNew = cl !== prevClCust;
          prevClCust = cl;
          const cp = CP[cl] ?? CP["12"];
          const label = `Class ${cl}${bn ? "  —  " + bn : ""}`;
          const dr = custWs.addRow([label, ...visibleTimeSlots.map(() => "")]);
          dr.height = 62;
          dr.eachCell({ includeEmpty: true }, (cell, col) => {
            const ts = isNew ? "medium" : "thin";
            const tc = isNew ? cp.dark : C_BORDER;
            if (col === 1) {
              cell.value     = label;
              cell.font      = { name: "Calibri", bold: true, size: 10, color: { argb: cp.dark } };
              cell.fill      = solidFill(cp.pale);
              cell.alignment = { horizontal: "left", vertical: "middle", wrapText: true, indent: 1 };
              cell.border    = { top:{style:ts,color:{argb:tc}}, left:{style:"thick",color:{argb:cp.mid}}, bottom:{style:"thin",color:{argb:cp.light}}, right:{style:"medium",color:{argb:cp.light}} };
            } else {
              const slotStart = visibleTimeSlots[col - 2]?.start;
              const sch = customGrid[cl]?.[bn]?.[slotStart];
              if (sch) {
                const isCust = sch.scheduleType === "custom";
                cell.value = {
                  richText: [
                    { text: exportTitle(sch) + "\n",               font: { name: "Calibri", bold: true, size: 11, color: { argb: isCust ? C_AMBER : cp.dark } } },
                    { text: (teachersLabel(sch) || "TBA") + "\n",font: { name: "Calibri", size: 9, italic: true, color: { argb: C_TEXT_MED } } },
                    { text: roomName(scheduleRooms, sch.roomNumber), font: { name: "Calibri", size: 9, bold: true, color: { argb: C_TEXT_LIGHT } } },
                    ...(ownTime(sch) ? [{ text: "\n" + ownTime(sch), font: { name: "Calibri", size: 9, color: { argb: C_TEXT_MED } } }] : []),
                    ...(sch.notes ? [{ text: "\n" + sch.notes, font: { name: "Calibri", size: 9, color: { argb: C_TEXT_MED } } }] : []),
                    ...(isCust ? [{ text: "\n★ Custom", font: { name: "Calibri", size: 8, bold: true, color: { argb: C_AMBER } } }] : []),
                  ],
                };
                cell.fill      = solidFill(isCust ? "FFFFF7ED" : cp.pale);
                cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
                cell.border    = { top:{style:ts,color:{argb:tc}}, left:{style:"thin",color:{argb:C_BORDER}}, bottom:{style:"thin",color:{argb:C_BORDER}}, right:{style:"thin",color:{argb:C_BORDER}} };
              } else {
                cell.fill   = solidFill(rowIndex % 2 === 0 ? C_WHITE : C_GRAY_BG);
                cell.border = { top:{style:ts,color:{argb:tc}}, left:{style:"thin",color:{argb:C_BORDER}}, bottom:{style:"thin",color:{argb:C_BORDER}}, right:{style:"thin",color:{argb:C_BORDER}} };
              }
            }
          });
        });

        addFooter(custWs, custAllRows.length + 6);

        const custBuf = await wb.xlsx.writeBuffer();
        saveAs(new Blob([custBuf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
          `CustomSchedule_${custDateStr}.xlsx`);
        // suppress unused-var lint for custNumCols (used implicitly via custWs column setup)
        void custNumCols;
      }

      toast.success("Timetable exported successfully");
    } catch (e) {
      console.error("Export failed:", e);
      toast.error("Export failed. Please try again.");
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-[70vh]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-emerald-600 mx-auto mb-4"></div>
          <p className="text-slate-600 font-medium">Loading schedule data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 flex items-center gap-3">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="w-8 h-8 text-emerald-600"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5"
            />
          </svg>
          Schedule Management
        </h1>
        <p className="text-slate-600 mt-2 text-sm sm:text-base">
          Manage regular and custom class schedules across all batches
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mb-8 border-b border-slate-200 pb-4">
        {[
          { key: "regular", label: "Regular Schedule", icon: "📅" },
          { key: "custom", label: "Custom Schedule", icon: "📝" },
          { key: "daily_view", label: "Daily View", icon: "📋" },
          { key: "room_occupancy", label: "Room Occupancy", icon: "🚪" },
          { key: "batches", label: "Batch Management", icon: "👥" },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key as "regular" | "custom" | "batches" | "daily_view" | "room_occupancy")}
            className={`px-4 py-2.5 rounded-lg text-sm font-semibold transition-all duration-200 flex items-center gap-2 ${
              activeTab === tab.key
                ? "bg-emerald-600 text-white shadow-lg shadow-emerald-500/30 scale-105"
                : "bg-white text-slate-600 hover:bg-slate-50 hover:shadow-md border border-slate-200 hover:border-emerald-200"
            }`}
          >
            <span className="text-base">{tab.icon}</span>
            <span className="hidden sm:inline">{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Time Slot Range */}
      {activeTab !== "batches" && (
        <div className="flex flex-wrap gap-4 mb-6 p-4 bg-white rounded-xl border border-slate-200 shadow-sm items-end justify-between">
          <div className="flex items-end gap-4 min-w-[220px]">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-600 mb-2 uppercase tracking-wide">
                Time Slots
              </label>
              <select
                value={timeSlotView}
                onChange={(e) => setTimeSlotView(e.target.value as TimeSlotView)}
                className="w-full px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-medium focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 bg-white transition-all"
              >
                <option value="morning">Morning Slots</option>
                <option value="morning2">Morning Slot - 2</option>
                <option value="evening">Evening Slots</option>
                <option value="all">All Slots</option>
              </select>
            </div>
            {canEditClasses && <AdminTimeSlotsConfig onTimeSlotsUpdated={() => loadTimeSlots(timeSlotView)} />}
            {canEditClasses && (
              <ManageRoomsConfig
                onRoomsUpdated={() => {
                  reloadRooms();
                  setRoomsVersion((v) => v + 1);
                }}
              />
            )}
            {canEditClasses && <TeacherNamesConfig />}
          </div>
        </div>
      )}

      {/* Regular Schedule - Timetable Grid */}
      {activeTab === "regular" && (
        <div>
          {/* Filters */}
          <div className="flex flex-wrap gap-4 mb-6 p-4 sm:p-6 bg-gradient-to-br from-white to-slate-50 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex-1 min-w-[140px]">
              <label className="block text-xs font-semibold text-slate-600 mb-2 uppercase tracking-wide">
                Class Level
              </label>
              <select
                value={filterClass}
                onChange={(e) => handleClassChange(e.target.value)}
                className="w-full px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-medium focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 bg-white transition-all"
              >
                {CLASS_LEVELS.map((c) => (
                  <option key={c} value={c}>
                    {classLabel(c)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-1 min-w-[140px]">
              <label className="block text-xs font-semibold text-slate-600 mb-2 uppercase tracking-wide">
                Batch
              </label>
              <select
                value={filterBatch}
                onChange={(e) => setFilterBatch(e.target.value)}
                className="w-full px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-medium focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 bg-white transition-all"
              >
                {getAvailableBatches(filterClass).length === 0 && (
                  <option value="">No batch (Class-level schedule)</option>
                )}
                {getAvailableBatches(filterClass).map((b) => (
                  <option key={b._id} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="ml-auto flex items-end gap-3">
              <button
                onClick={exportToExcel}
                className="bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 px-4 py-2.5 rounded-lg text-sm font-semibold flex items-center gap-2 shadow-sm hover:shadow-md transition-all duration-200"
                title="Export schedule as Excel"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                </svg>
                Export Excel
              </button>
              {canEditClasses && (
                <button
                  onClick={() => {
                    resetForm();
                    setFormData((prev) => ({
                      ...prev,
                      scheduleType: "regular",
                      classLevel: filterClass,
                      batch: filterBatch,
                      batches: filterBatch ? [filterBatch] : [],
                    }));
                    setIsModalOpen(true);
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold flex items-center gap-2 shadow-lg shadow-emerald-500/30 hover:shadow-xl transition-all duration-200 hover:scale-105"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-4 h-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2}
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 4.5v15m7.5-7.5h-15"
                    />
                  </svg>
                  Add Class
                </button>
              )}
            </div>
          </div>

          {/* Timetable Grid */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-lg">
            <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-slate-300 scrollbar-track-slate-100">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-gradient-to-r from-emerald-50 to-teal-50">
                    <th className="px-4 py-4 text-left text-xs font-bold text-slate-700 uppercase tracking-wider border-b-2 border-r border-emerald-200 w-32 sticky left-0 bg-emerald-50 z-10 shadow-sm">
                      Day / Time
                    </th>
                    {visibleTimeSlots.map((slot) => (
                      <th
                        key={slot.start}
                        className="px-3 py-4 text-center text-xs font-bold text-slate-700 border-b-2 border-r border-emerald-200 min-w-[150px]"
                      >
                        <div className="font-semibold">{slot.label}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {DAYS.slice(1, 7).map((day, idx) => {
                    const dayIndex = idx + 1; // Monday = 1
                    return (
                      <tr key={day} className="hover:bg-emerald-50/30 transition-colors">
                        <td className="px-4 py-4 font-bold text-sm text-slate-800 border-r-2 border-b border-slate-200 bg-slate-50 sticky left-0 z-10 shadow-sm">
                          {day}
                        </td>
                        {visibleTimeSlots.map((slot) => {
                          const regGrid = timetableGrid as Record<string, Record<string, Schedule>>;
                          const cell = regGrid[dayIndex]?.[slot.start];
                          return (
                            <td
                              key={slot.start}
                              onClick={() =>
                                openCellModal(dayIndex, slot.start)
                              }
                              className={`px-2 py-2 border-r border-b border-slate-200 ${canEditClasses ? "cursor-pointer" : "cursor-default"} hover:bg-emerald-100/50 transition-all duration-200 group`}
                            >
                              {cell ? (
                                <div className="bg-gradient-to-br from-emerald-50 to-teal-50 border-2 border-emerald-300 rounded-lg p-3 min-h-[80px] hover:shadow-lg transition-shadow duration-200 hover:scale-105 transform">
                                  <p className="font-bold text-sm text-emerald-900 truncate mb-1">
                                    {cell.subject}
                                    {cell.type === "exam" && <TestBadge />}
                                  </p>
                                  <div className="flex items-center justify-between text-xs text-slate-600 mt-2">
                                    <span className="flex items-center gap-1">
                                      <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd" />
                                      </svg>
                                      {roomName(scheduleRooms, cell.roomNumber)}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-600 truncate mt-1 font-medium">
                                    {teachersLabel(cell) || cell.teacherId || 'TBA'}
                                  </p>
                                  <OwnTime time={ownTime(cell)} />
                                  <CellNotes notes={cell.notes} />
                                </div>
                              ) : (
                                <div className={`h-full min-h-[80px] w-full flex items-center justify-center opacity-0 ${canEditClasses ? "group-hover:opacity-100" : ""} transition-opacity duration-200`}>
                                  <div className="text-center">
                                    <span className="text-3xl font-light text-emerald-400">+</span>
                                    <p className="text-[10px] text-slate-400 mt-1">Add Class</p>
                                  </div>
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Custom Schedule - Matrix View */}
      {activeTab === "custom" && (
        <div className="space-y-6">
          {/* Controls */}
          <div className="flex flex-wrap gap-4 p-4 bg-white rounded-xl border border-slate-200 items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="bg-slate-50 p-1 rounded-lg border border-slate-200 flex items-center">
                <button
                  onClick={() => setCustomDateKey((key) => addDays(key, -1))}
                  className="p-2 hover:bg-white rounded shadow-sm transition-colors text-slate-600"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                </button>
                <div className="px-4 text-center min-w-[200px]">
                  <p className="text-sm font-semibold text-slate-800">
                    {formatDateKey(customDateKey, 'en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                  </p>
                </div>
                <button
                  onClick={() => setCustomDateKey((key) => addDays(key, 1))}
                  className="p-2 hover:bg-white rounded shadow-sm transition-colors text-slate-600"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
                  </svg>
                </button>
              </div>
              <button 
                onClick={() => setCustomDateKey(todayKey())}
                className="text-sm text-emerald-600 font-medium hover:text-emerald-700 underline"
              >
                Jump to Today
              </button>
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <button
                onClick={exportToExcel}
                className="bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 px-4 py-2.5 rounded-lg text-sm font-semibold flex items-center gap-2 shadow-sm hover:shadow-md transition-all duration-200"
                title="Export schedule as Excel"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                </svg>
                Export Excel
              </button>
              {canEditClasses && (
                <>
                  {/* Destructive, so it is styled as such and sits apart from the
                      additive actions. Silent by design — see handleClearDay. */}
                  <button
                    onClick={handleClearDay}
                    disabled={clearingDay}
                    className="bg-white hover:bg-red-50 text-red-600 border border-red-200 px-4 py-2.5 rounded-lg text-sm font-semibold flex items-center gap-2 shadow-sm hover:shadow-md transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Publish this date without classes. No notifications are sent."
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                    </svg>
                    {clearingDay ? "Clearing…" : "Clear Day"}
                  </button>
                  <button
                    onClick={() => setImporting({ dateKey: customDateKey, openDraft: false })}
                    className="bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 px-4 py-2.5 rounded-lg text-sm font-semibold flex items-center gap-2 shadow-sm hover:shadow-md transition-all duration-200"
                    title="Import a day from its Excel sheet or a photo of it"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M7.5 7.5L12 3m0 0l4.5 4.5M12 3v13.5" />
                    </svg>
                    Upload Schedule
                  </button>
                  <button
                    onClick={() => {
                      resetForm();
                      setFormData(prev => ({
                        ...prev,
                        scheduleType: 'custom',
                        date: customDateKey
                      }));
                      setIsModalOpen(true);
                    }}
                    className="bg-amber-600 hover:bg-amber-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold flex items-center gap-2 shadow-lg shadow-amber-500/30 hover:shadow-xl transition-all duration-200 hover:scale-105 w-full sm:w-auto justify-center"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                    Add Schedule
                  </button>
                </>
              )}
            </div>
          </div>

          {canEditClasses && dayStatus?.dateKey === customDateKey && (
            <ScheduleDayBar
              day={dayStatus.day}
              failed={dayStatus.failed}
              empty={dayStatus.classes === 0}
              onContinueDraft={() => setImporting({ dateKey: customDateKey, openDraft: true })}
              onShowVersions={() => setVersionsOf(customDateKey)}
              onUnpublish={handleUnpublish}
              unpublishing={unpublishing}
            />
          )}
          <HiddenClasses count={hiddenClasses} />

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider w-48 sticky left-0 bg-slate-50 z-10 border-r border-slate-200">
                      Class / Batch
                    </th>
                    {visibleTimeSlots.map((slot) => (
                      <th
                        key={slot.start}
                        className="px-2 py-3 text-center text-xs font-semibold text-slate-500 border-r border-slate-200 min-w-[120px]"
                      >
                        {slot.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {/* Generate rows for every Class + Batch combination */}
                  {CLASS_LEVELS.flatMap(classLevel => {
                    const classBatches = batches.filter(b => b.classLevels.includes(classLevel));
                    if (classBatches.length === 0) {
                      return [{ classLevel, batchName: "" }];
                    }
                    return classBatches.map(batch => ({ classLevel, batchName: batch.name }));
                  }).map((row) => (
                    <tr key={`${row.classLevel}-${row.batchName || "no-batch"}`} className="hover:bg-slate-50/50 group">
                      <td className="px-4 py-3 sticky left-0 bg-white group-hover:bg-slate-50/50 border-r border-slate-200 z-10">
                        <div className="flex flex-col">
                          <span className="font-semibold text-slate-700 text-sm">{classLabel(row.classLevel)}</span>
                          <span className="text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full w-fit mt-1">
                            {row.batchName || "No batch"}
                          </span>
                        </div>
                      </td>
                      {visibleTimeSlots.map((slot) => {
                        // In Custom mode, timetableGrid structure is: grid[classLevel][batchName][timeSlot]
                        const customGrid = timetableGrid as Record<string, Record<string, Record<string, Schedule>>>;
                        const cell = customGrid[row.classLevel]?.[row.batchName]?.[slot.start];
                        
                        return (
                          <td
                            key={slot.start}
                            onClick={() => {
                              // Pass class and batch specifically for this cell
                              const dateString = customDateKey;
                              openCellModal(0, slot.start, dateString, row.classLevel, row.batchName);
                            }}
                            className={`px-1 py-1 border-r border-slate-100 ${canEditClasses ? "cursor-pointer" : "cursor-default"} hover:bg-emerald-50 transition-colors relative`}
                          >
                            {cell ? (
                              <div className="bg-white border border-l-4 border-l-emerald-500 border-slate-200 rounded p-1.5 shadow-sm h-full min-h-[60px] hover:shadow-md transition-shadow">
                                <p className="font-semibold text-xs text-slate-800 truncate leading-tight mb-0.5" title={cell.subject}>
                                  {cell.subject}
                                  {cell.type === "exam" && <TestBadge />}
                                </p>
                                <p className="text-[10px] text-slate-500 truncate" title={getBatchDisplayLabel(cell)}>
                                  {getBatchDisplayLabel(cell)}
                                </p>
                                <div className="flex items-center justify-between text-[10px] text-slate-500">
                                  <span className="truncate max-w-[70px]" title={roomName(scheduleRooms, cell.roomNumber)}>{roomName(scheduleRooms, cell.roomNumber)}</span>
                                  <span className="truncate max-w-[60px]" title={teachersLabel(cell) || cell.teacherId || 'TBA'}>
                                    {namesOfTeachers(cell).map((name) => name.split(' ')[0]).join(', ') || cell.teacherId || 'TBA'}
                                  </span>
                                </div>
                                <OwnTime time={ownTime(cell)} />
                                <CellNotes notes={cell.notes} />
                              </div>
                            ) : (
                              <div className={`h-full min-h-[60px] w-full flex items-center justify-center opacity-0 ${canEditClasses ? "group-hover:opacity-100" : ""} text-slate-300`}>
                                <span className="text-xl font-light">+</span>
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  {batches.length === 0 && (
                    <tr>
                      <td colSpan={visibleTimeSlots.length + 1} className="p-8 text-center text-slate-500">
                        No batches found. Please create batches first.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Daily View - Institute Wide */}
      {activeTab === "daily_view" && (
        <div className="space-y-6">
          {/* Controls */}
          <div className="flex flex-wrap gap-4 p-4 bg-white rounded-xl border border-slate-200 items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="bg-slate-50 p-1 rounded-lg border border-slate-200 flex items-center">
                <button
                  onClick={() => setCustomDateKey((key) => addDays(key, -1))}
                  className="p-2 hover:bg-white rounded shadow-sm transition-colors text-slate-600"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                </button>
                <div className="px-4 text-center min-w-[200px]">
                  <p className="text-sm font-semibold text-slate-800">
                    {formatDateKey(customDateKey, 'en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                  </p>
                </div>
                <button
                  onClick={() => setCustomDateKey((key) => addDays(key, 1))}
                  className="p-2 hover:bg-white rounded shadow-sm transition-colors text-slate-600"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
                  </svg>
                </button>
              </div>
              <button 
                onClick={() => setCustomDateKey(todayKey())}
                className="text-sm text-emerald-600 font-medium hover:text-emerald-700 underline"
              >
                Jump to Today
              </button>
            </div>

            <button
              onClick={exportToExcel}
              className="bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 px-4 py-2.5 rounded-lg text-sm font-semibold flex items-center gap-2 shadow-sm hover:shadow-md transition-all duration-200"
              title="Export as professional Excel file"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
              </svg>
              Export Excel
            </button>
          </div>

          {viewedDay?.dateKey === customDateKey && (
            <p className="text-sm font-medium text-slate-600">{daySourceLabel(viewedDay)}</p>
          )}
          <HiddenClasses count={hiddenClasses} />

          {/* Same Table Structure as Custom View (Read Only or Editable?) - Editable is fine */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider w-48 sticky left-0 bg-slate-50 z-10 border-r border-slate-200">
                      Class / Batch
                    </th>
                    {visibleTimeSlots.map((slot) => (
                      <th
                        key={slot.start}
                        className="px-2 py-3 text-center text-xs font-semibold text-slate-500 border-r border-slate-200 min-w-[120px]"
                      >
                        {slot.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {CLASS_LEVELS.flatMap(classLevel => {
                    const classBatches = batches.filter(b => b.classLevels.includes(classLevel));
                    if (classBatches.length === 0) {
                      return [{ classLevel, batchName: "" }];
                    }
                    return classBatches.map(batch => ({ classLevel, batchName: batch.name }));
                  }).map((row) => (
                    <tr key={`${row.classLevel}-${row.batchName || "no-batch"}`} className="hover:bg-slate-50/50 group">
                      <td className="px-4 py-3 sticky left-0 bg-white group-hover:bg-slate-50/50 border-r border-slate-200 z-10">
                        <div className="flex flex-col">
                          <span className="font-semibold text-slate-700 text-sm">{classLabel(row.classLevel)}</span>
                          <span className="text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full w-fit mt-1">
                            {row.batchName || "No batch"}
                          </span>
                        </div>
                      </td>
                      {visibleTimeSlots.map((slot) => {
                        const customGrid = timetableGrid as Record<string, Record<string, Record<string, Schedule>>>;
                        const cell = customGrid[row.classLevel]?.[row.batchName]?.[slot.start];
                        
                        return (
                          <td
                            key={slot.start}
                            onClick={() => {
                              // Enable editing even in Daily View for convenience
                              const dateString = customDateKey;
                              const dayOfWk = weekdayOf(customDateKey);
                              // However, if we edit, we should be careful about 'ScheduleType'.
                              // If it's a regular schedule displayed here, editing it might be tricky if we want to change just this instance.
                              // But the system seems to support overrides via Custom Schedules. 
                              // If we create/update here, let's treat it as creating a 'Custom' schedule overriding whatever was there?
                              // Or just allow viewing.
                              // The user asked to View / Export. Editing is a bonus but might cause confusion if it edits the underlying regular schedule.
                              // But wait, the backend endpoint merges Regular and Custom.
                              // If we edit a 'Regular' item here, we probably want to create a 'Custom' exception for this date?
                              // For now, let's allow opening the modal. If it's regular, saving it as 'regular' changes it for all weeks.
                              // Ideally we should switch to 'Custom' type if editing a specific date instance of a regular schedule.
                              // TO keep it simple, I'll pass 'custom' as default type for new events here.
                              openCellModal(dayOfWk, slot.start, dateString, row.classLevel, row.batchName);
                            }}
                            className={`px-1 py-1 border-r border-slate-100 ${canEditClasses ? "cursor-pointer" : "cursor-default"} hover:bg-emerald-50 transition-colors relative`}
                          >
                            {cell ? (
                              <div className={`border border-l-4 ${cell.scheduleType === 'custom' ? 'border-l-amber-500 bg-amber-50' : 'border-l-emerald-500 bg-white'} border-slate-200 rounded p-1.5 shadow-sm h-full min-h-[60px] hover:shadow-md transition-shadow`}>
                                <p className="font-semibold text-xs text-slate-800 truncate leading-tight mb-0.5" title={cell.subject}>
                                  {cell.subject}
                                  {cell.type === "exam" && <TestBadge />}
                                </p>
                                <p className="text-[10px] text-slate-500 truncate" title={getBatchDisplayLabel(cell)}>
                                  {getBatchDisplayLabel(cell)}
                                </p>
                                <div className="flex items-center justify-between text-[10px] text-slate-500">
                                  <span className="truncate max-w-[70px]" title={roomName(scheduleRooms, cell.roomNumber)}>{roomName(scheduleRooms, cell.roomNumber)}</span>
                                  <span className="truncate max-w-[60px]" title={teachersLabel(cell) || cell.teacherId || 'TBA'}>
                                    {namesOfTeachers(cell).map((name) => name.split(' ')[0]).join(', ') || cell.teacherId || 'TBA'}
                                  </span>
                                </div>
                                <OwnTime time={ownTime(cell)} />
                                <CellNotes notes={cell.notes} />
                                {cell.scheduleType === 'custom' && <span className="text-[9px] text-amber-600 font-bold block mt-0.5">Custom</span>}
                              </div>
                            ) : (
                              <div className={`h-full min-h-[60px] w-full flex items-center justify-center opacity-0 ${canEditClasses ? "group-hover:opacity-100" : ""} text-slate-300`}>
                                <span className="text-xl font-light">+</span>
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Room Occupancy - occupied / vacant rooms per slot */}
      {activeTab === "room_occupancy" && (
        <RoomOccupancyView
          slots={visibleTimeSlots}
          dateKey={customDateKey}
          onDateChange={setCustomDateKey}
          classLabel={classLabel}
          instituteName={instituteName}
          refreshKey={roomsVersion}
        />
      )}

      {/* Batch Management */}
      {activeTab === "batches" && (
        <AdminBatchManagement onBatchUpdate={loadInitialData} />
      )}

      {/* Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => { if (!submitting) setIsModalOpen(false); }}
              className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden"
            >
              <div className="p-6 border-b border-gray-100 bg-gray-50/50">
                <h2 className="text-lg font-bold text-gray-800">
                  {editingSchedule ? "Edit Schedule" : "New Schedule"}
                </h2>
              </div>

              <form
                onSubmit={handleSubmit}
                className="p-6 space-y-4 max-h-[70vh] overflow-y-auto"
              >
                {/* Inline error banner */}
                {formError && (
                  <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
                    <svg className="w-4 h-4 text-red-500 mt-0.5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                    </svg>
                    <p className="text-sm text-red-700 font-medium">{formError}</p>
                  </div>
                )}
                {/* Title & Subject */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Title
                    </label>
                    <input
                      type="text"
                      value={formData.title}
                      onChange={(e) =>
                        setFormData({ ...formData, title: e.target.value })
                      }
                      placeholder="e.g. Physics Class"
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Subject
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.subject}
                      onChange={(e) =>
                        setFormData({ ...formData, subject: e.target.value })
                      }
                      placeholder="e.g. Physics"
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    />
                  </div>
                </div>

                {/* Class & Batch */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Class
                    </label>
                    <select
                      value={formData.classLevel}
                      onChange={(e) => {
                        const newClass = e.target.value;
                        const available = getAvailableBatches(newClass);
                        setFormData({
                          ...formData,
                          classLevel: newClass,
                          batch: available.length > 0 ? available[0].name : "",
                          batches: available.length > 0 ? [available[0].name] : [],
                        });
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    >
                      {CLASS_LEVELS.map((c) => (
                        <option key={c} value={c}>
                          {classLabel(c)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Batches
                    </label>
                    {getAvailableBatches(formData.classLevel).length === 0 ? (
                      <div className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-500 bg-gray-50">
                        No batch for this class (class-level schedule)
                      </div>
                    ) : (
                      <div className="border border-gray-200 rounded-lg overflow-hidden divide-y divide-gray-100 max-h-[160px] overflow-y-auto">
                        {getAvailableBatches(formData.classLevel).map((b) => {
                          const checked = formData.batches.includes(b.name);
                          return (
                            <label
                              key={b._id}
                              className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-colors ${checked ? "bg-emerald-50" : "hover:bg-gray-50"}`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  const next = checked
                                    ? formData.batches.filter((n) => n !== b.name)
                                    : [...formData.batches, b.name];
                                  setFormData({ ...formData, batches: next, batch: next[0] || "" });
                                }}
                                className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                              />
                              <span className={`text-sm font-medium ${checked ? "text-emerald-700" : "text-gray-700"}`}>
                                {b.name}
                              </span>
                              {checked && (
                                <svg className="w-4 h-4 text-emerald-500 ml-auto" fill="currentColor" viewBox="0 0 20 20">
                                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                </svg>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Day/Date & Time */}
                {formData.scheduleType === "regular" ? (
                  <>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Day of Week
                        </label>
                        <select
                          value={formData.dayOfWeek}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              dayOfWeek: Number(e.target.value),
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                        >
                          {DAYS.slice(1, 7).map((day, idx) => (
                            <option key={day} value={idx + 1}>
                              {day}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-end pb-2">
                        <label className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={allowCustomRegularTime}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setAllowCustomRegularTime(checked);
                              if (!checked) {
                                const matched = visibleTimeSlots.find((slot) => slot.start === formData.startTimeSlot);
                                const fallback = matched || visibleTimeSlots[0];
                                if (fallback) {
                                  setFormData((prev) => ({
                                    ...prev,
                                    startTimeSlot: fallback.start,
                                    endTimeSlot: fallback.end,
                                  }));
                                }
                              }
                            }}
                            className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          Edit any time slot (custom)
                        </label>
                      </div>
                    </div>

                    {allowCustomRegularTime ? (
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Start Time
                          </label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                              <ClockIcon className="h-4 w-4 text-gray-400" />
                            </div>
                            <input
                              type="time"
                              required
                              value={formData.startTimeSlot}
                              onChange={(e) =>
                                setFormData({ ...formData, startTimeSlot: e.target.value })
                              }
                              className="w-full pl-10 pr-3 py-2 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-gray-50/50 hover:bg-white transition-colors"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            End Time
                          </label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                              <ClockIcon className="h-4 w-4 text-gray-400" />
                            </div>
                            <input
                              type="time"
                              required
                              value={formData.endTimeSlot}
                              onChange={(e) =>
                                setFormData({ ...formData, endTimeSlot: e.target.value })
                              }
                              className="w-full pl-10 pr-3 py-2 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-gray-50/50 hover:bg-white transition-colors"
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Time Slot
                        </label>
                        <select
                          value={formData.startTimeSlot}
                          onChange={(e) => {
                            const slot = visibleTimeSlots.find(
                              (t) => t.start === e.target.value
                            );
                            setFormData({
                              ...formData,
                              startTimeSlot: e.target.value,
                              endTimeSlot: slot?.end || "",
                            });
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                        >
                          {visibleTimeSlots.map((slot) => (
                            <option key={slot.start} value={slot.start}>
                              {slot.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Date
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                          <CalendarIcon className="h-4 w-4 text-gray-400" />
                        </div>
                        <input
                          type="date"
                          required
                          value={formData.date}
                          onChange={(e) =>
                            setFormData({ ...formData, date: e.target.value })
                          }
                          className="w-full pl-10 pr-3 py-2 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-gray-50/50 hover:bg-white transition-colors"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Start Time
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <ClockIcon className="h-4 w-4 text-gray-400" />
                          </div>
                          <input
                            type="time"
                            required
                            value={formData.startTimeSlot}
                            onChange={(e) =>
                              setFormData({ ...formData, startTimeSlot: e.target.value })
                            }
                            className="w-full pl-10 pr-3 py-2 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-gray-50/50 hover:bg-white transition-colors"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          End Time
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <ClockIcon className="h-4 w-4 text-gray-400" />
                          </div>
                          <input
                            type="time"
                            required
                            value={formData.endTimeSlot}
                            onChange={(e) =>
                              setFormData({ ...formData, endTimeSlot: e.target.value })
                            }
                            className="w-full pl-10 pr-3 py-2 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-gray-50/50 hover:bg-white transition-colors"
                          />
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* Room & Teacher */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Room
                    </label>
                    <select
                      value={formData.roomNumber ?? ""}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          roomNumber: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    >
                      {/* The institute's rooms (Manage Rooms). The value is the
                          room's PERMANENT number — what the schedule stores —
                          and the label its current name. Switched-off rooms
                          are not offered, except the one an edited class is
                          already in, so editing never silently moves a class.
                          A class may also have no room. */}
                      <option value="">No room</option>
                      {bookableRooms(scheduleRooms, editingSchedule?.roomNumber).map((room) => (
                        <option key={room.number} value={room.number}>
                          {room.name}
                          {room.active ? "" : " (switched off)"}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Teacher
                    </label>
                    <select
                      value={formData.teacherId}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          teacherId: e.target.value,
                          coTeachers: coTeachersWithout(formData.coTeachers, e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    >
                      <option value="">Select Teacher</option>
                      {teachers.map((t) => {
                        const isOnLeave = isTeacherOnLeave(t.id);
                        return (
                          <option 
                            key={t.id} 
                            value={t.id}
                            disabled={isOnLeave}
                            style={isOnLeave ? { color: '#9ca3af', fontStyle: 'italic' } : {}}
                          >
                            {t.name}{isOnLeave ? ' (on Leave)' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

                {/* Other teachers & note */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <p className="block text-sm font-medium text-gray-700 mb-1">Other Teachers (Optional)</p>
                    <CoTeacherPicker
                      coTeachers={formData.coTeachers}
                      mainTeacherId={formData.teacherId}
                      teachers={teachers}
                      unavailable={(id) => (isTeacherOnLeave(id) ? "on Leave" : undefined)}
                      onChange={(coTeachers) => setFormData({ ...formData, coTeachers })}
                    />
                  </div>
                  <div>
                    <label htmlFor="schedule-notes" className="block text-sm font-medium text-gray-700 mb-1">
                      Note for students (Optional)
                    </label>
                    <input
                      id="schedule-notes"
                      type="text"
                      maxLength={500}
                      value={formData.notes}
                      onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                      placeholder="e.g. Extra Class"
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    />
                  </div>
                </div>

                {/* Student Selection (Optional - for targeting specific students) */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-sm font-medium text-gray-700">
                      Target Students (Optional)
                    </label>
                    {formData.selectedStudents.length > 0 && (
                      <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-1 rounded-full">
                        {formData.selectedStudents.length} selected
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="🔍 Search students by name..."
                    onChange={(e) => {
                      const searchEl =
                        document.getElementById("student-search");
                      if (searchEl)
                        searchEl.dataset.search = e.target.value.toLowerCase();
                      // Force re-render
                      setFormData({ ...formData });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 mb-2"
                  />
                  <div
                    id="student-search"
                    data-search=""
                    className="max-h-48 overflow-y-auto border border-gray-200 rounded-lg p-2"
                  >
                    {students
                      .filter((s) => {
                        const searchEl = document.getElementById("student-search");
                        const search = searchEl?.dataset.search || "";
                        const searchMatch = !search || s.name.toLowerCase().includes(search);
                        if (!searchMatch) return false;

                        if (formData.batches.length <= 1) return true;
                        return !!s.batch && formData.batches.includes(s.batch);
                      })
                      .map((s) => (
                        <label
                          key={s.id}
                          className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={formData.selectedStudents.includes(s.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setFormData({
                                  ...formData,
                                  selectedStudents: [
                                    ...formData.selectedStudents,
                                    s.id,
                                  ],
                                });
                              } else {
                                setFormData({
                                  ...formData,
                                  selectedStudents:
                                    formData.selectedStudents.filter(
                                      (id) => id !== s.id
                                    ),
                                });
                              }
                            }}
                            className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <span className="text-sm text-gray-700">{s.name}</span>
                          <span className="text-xs text-gray-400 ml-auto flex items-center gap-1">
                             {s.source === 'firebase' && <span className="text-[10px] bg-orange-100 text-orange-600 px-1 rounded">FB</span>}
                             {s.classLevel || "?"} - {s.batch || "?"}
                          </span>
                        </label>
                      ))}
                    {students.length === 0 && (
                      <p className="text-sm text-gray-400 text-center py-4">
                        {formData.classLevel ? "No students found" : "Select Class to view students"}
                      </p>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    Leave empty to notify all students in the selected batches or class
                  </p>
                </div>

                {/* Actions */}
                <div className="pt-4 flex gap-3">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => { if (!submitting) setIsModalOpen(false); }}
                    className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 text-gray-700 font-medium hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Cancel
                  </button>
                  {editingSchedule && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleDelete(editingSchedule._id)}
                      className="px-4 py-2.5 rounded-xl bg-red-50 text-red-600 font-medium hover:bg-red-100 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Delete
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 px-4 py-2.5 rounded-xl bg-emerald-600 text-white font-medium hover:bg-emerald-700 shadow-lg shadow-emerald-500/25 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {submitting ? (
                      <>
                        <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                        </svg>
                        {editingSchedule ? "Saving..." : "Creating..."}
                      </>
                    ) : (
                      editingSchedule ? "Save Changes" : "Create Schedule"
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {importing && (
        <ScheduleImportFlow
          {...importing}
          batches={batches}
          teachers={teachers}
          visibleTimeSlots={visibleTimeSlots}
          classLevels={CLASS_LEVELS}
          onClose={(draftDate) => {
            setImporting(null);
            showDay(draftDate ?? customDateKey);
          }}
          onPublished={(publishedDate) => {
            setImporting(null);
            showDay(publishedDate);
            loadSchedules();
          }}
        />
      )}

      {versionsOf && (
        <ScheduleVersionsPanel
          dateKey={versionsOf}
          onClose={() => setVersionsOf(null)}
          onRestored={() => {
            setVersionsOf(null);
            showDay(versionsOf);
            loadSchedules();
          }}
        />
      )}
    </div>
  );
}
// ... (loadInitialData is unchanged)


