/**
 * Room occupancy grid — rooms down the side, time slots across, each cell
 * occupied / vacant / clash. Pure; drawn by RoomOccupancyView.
 *
 * The server (`GET /schedule/room-occupancy`) sends the rooms and the day's
 * sessions with combined batches and duplicate copies already merged. This
 * module lays them against whichever slot set the admin is viewing, so the
 * report always matches the timetable grid on screen.
 */
import type { DayInfo } from "./dayView";
import type { ScheduleRoom } from "./rooms";
import { nowSlotIST, todayKey } from "../istDate";

export interface OccupancySession {
  ids: string[];
  roomNumber: number | null;
  start: string;
  end: string;
  subject: string;
  kind: "class" | "exam" | "event";
  classLevel: string;
  batches: string[];
  teacherName: string;
  scheduleType: "regular" | "custom";
  clash: boolean;
}

export interface RoomOccupancyPayload {
  date: string;
  /** Missing from older servers. */
  day?: DayInfo;
  dayOfWeek: number;
  holiday: { name: string; type: string } | null;
  rooms: ScheduleRoom[];
  sessions: OccupancySession[];
}

export interface OccupancySlot {
  start: string;
  end: string;
  label: string;
}

export type CellStatus = "vacant" | "occupied" | "clash";

export interface OccupancyCell {
  status: CellStatus;
  sessions: OccupancySession[];
}

export interface OccupancyRow {
  key: string;
  label: string;
  /** Null for the "No room" row and for numbers that are no room. */
  room: ScheduleRoom | null;
  /** Counts toward vacancy: a switched-on room. */
  available: boolean;
  note?: string;
  cells: OccupancyCell[];
  occupied: number;
  vacant: number;
}

export interface OccupancyGrid {
  rows: OccupancyRow[];
  /** Switched-on rooms with nothing in them, per slot (same order as slots). */
  freeBySlot: ScheduleRoom[][];
  summary: {
    rooms: number;
    roomSlots: number;
    occupied: number;
    vacant: number;
    /** Whole-number percentage of available room-slots in use. */
    utilisation: number;
    clashCells: number;
    withoutRoom: number;
    /** Classes that overlap none of the slots on screen (another slot range). */
    outsideSlots: number;
  };
}

function overlaps(a: { start: string; end: string }, b: { start: string; end: string }): boolean {
  return a.start < b.end && b.start < a.end;
}

function cellFor(sessions: OccupancySession[], slot: OccupancySlot): OccupancyCell {
  const inSlot = sessions.filter((s) => overlaps(s, slot));
  if (inSlot.length === 0) return { status: "vacant", sessions: [] };
  // Two different occupancies overlapping EACH OTHER inside this slot. Two
  // back-to-back half-hour classes inside an hour slot are not a clash. Nor are
  // two classes one teacher takes together: the server knows who teaches, so it
  // says which sessions clash.
  const clashing = inSlot.filter((s) => s.clash);
  for (let i = 0; i < clashing.length; i += 1) {
    for (let j = i + 1; j < clashing.length; j += 1) {
      if (overlaps(clashing[i], clashing[j])) return { status: "clash", sessions: inSlot };
    }
  }
  return { status: "occupied", sessions: inSlot };
}

export function buildOccupancyGrid(payload: RoomOccupancyPayload, slots: OccupancySlot[]): OccupancyGrid {
  const byRoom = new Map<number | null, OccupancySession[]>();
  for (const session of payload.sessions) {
    const key = session.roomNumber;
    if (!byRoom.has(key)) byRoom.set(key, []);
    byRoom.get(key)!.push(session);
  }

  const known = new Set(payload.rooms.map((r) => r.number));
  const rows: OccupancyRow[] = [];

  const pushRow = (row: Omit<OccupancyRow, "cells" | "occupied" | "vacant">, sessions: OccupancySession[]) => {
    const cells = slots.map((slot) => cellFor(sessions, slot));
    const occupied = cells.filter((c) => c.status !== "vacant").length;
    rows.push({ ...row, cells, occupied, vacant: cells.length - occupied });
  };

  // Switched-on rooms, in the institute's order — vacant ones included, which
  // is the point of the report.
  for (const room of payload.rooms.filter((r) => r.active)) {
    pushRow({ key: `room-${room.number}`, label: room.name, room, available: true }, byRoom.get(room.number) ?? []);
  }
  // Switched-off rooms only when something is still booked there.
  for (const room of payload.rooms.filter((r) => !r.active)) {
    const sessions = byRoom.get(room.number) ?? [];
    if (sessions.length) {
      pushRow({ key: `room-${room.number}`, label: room.name, room, available: false, note: "Switched off" }, sessions);
    }
  }
  // Numbers that are no room at all (should not happen; never hidden if it does).
  for (const [number, sessions] of byRoom) {
    if (number === null || known.has(number)) continue;
    pushRow({ key: `unknown-${number}`, label: `Room ${number}`, room: null, available: false, note: "Not in room list" }, sessions);
  }
  const noRoom = byRoom.get(null) ?? [];
  if (noRoom.length) {
    pushRow({ key: "no-room", label: "No room set", room: null, available: false, note: "Classes without a room" }, noRoom);
    // Classes that share only the LACK of a room are in nobody's way.
    for (const cell of rows[rows.length - 1].cells) {
      if (cell.status === "clash") cell.status = "occupied";
    }
  }

  const availableRows = rows.filter((r) => r.available);
  const freeBySlot = slots.map((_, i) =>
    availableRows.filter((r) => r.cells[i].status === "vacant").map((r) => r.room as ScheduleRoom)
  );

  const roomSlots = availableRows.length * slots.length;
  const occupied = availableRows.reduce((n, r) => n + r.occupied, 0);
  return {
    rows,
    freeBySlot,
    summary: {
      rooms: availableRows.length,
      roomSlots,
      occupied,
      vacant: roomSlots - occupied,
      utilisation: roomSlots ? Math.round((occupied / roomSlots) * 100) : 0,
      clashCells: rows.reduce((n, r) => n + r.cells.filter((c) => c.status === "clash").length, 0),
      withoutRoom: noRoom.length,
      outsideSlots: payload.sessions.filter((s) => !slots.some((slot) => overlaps(s, slot))).length,
    },
  };
}

/**
 * Index of the slot running right now on `dateKey` (an IST date), or -1.
 * "Now" is the IST clock, whatever the device's timezone.
 */
export function currentSlotIndex(slots: OccupancySlot[], dateKey: string, now: Date = new Date()): number {
  if (todayKey(now) !== dateKey) return -1;
  const hhmm = nowSlotIST(now);
  return slots.findIndex((slot) => slot.start <= hhmm && hhmm < slot.end);
}
