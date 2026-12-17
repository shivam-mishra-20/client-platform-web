"use client";
/**
 * Schedule rooms — the rooms a class can be timetabled into.
 *
 * Source of truth: `GET /schedule/rooms` (central-be core/config/scheduleRooms.ts).
 * Each room has a PERMANENT `number` — what a schedule's `roomNumber` stores —
 * and an editable `name`. So:
 *
 *   - always show `roomName(rooms, n)`, never "Room " + n: a renamed room
 *     ("Room 4" → "Physics Lab") must read the same on every screen;
 *   - pickers offer `active` rooms only, but labels resolve switched-off rooms
 *     too, so an old class never loses its room name.
 *
 * Until an institute saves its own list the server returns "Room 1".."Room 11"
 * as numbers 1..11 — exactly what every existing class already points at.
 */
import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../api";
import { readAliases } from "./aliases";

export interface ScheduleRoom {
  number: number;
  name: string;
  capacity: number;
  active: boolean;
  /** Other ways the daily sheet writes the room ("p2", "staff room p"). */
  aliases: string[];
  /** Live classes booked into the room. Only present with `?usage=1`. */
  classCount?: number;
}

/** Used only when the rooms request fails, so the page still renders. */
export const FALLBACK_SCHEDULE_ROOMS: ScheduleRoom[] = Array.from({ length: 11 }, (_, i) => ({
  number: i + 1,
  name: `Room ${i + 1}`,
  capacity: 20,
  active: true,
  aliases: [],
}));

export function parseRooms(value: unknown): ScheduleRoom[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((r) => r && Number.isInteger(Number(r.number)) && typeof r.name === "string")
    .map((r) => ({
      number: Number(r.number),
      name: String(r.name),
      capacity: Number(r.capacity) || 0,
      active: r.active !== false,
      aliases: readAliases(r.aliases),
      ...(r.classCount !== undefined ? { classCount: Number(r.classCount) || 0 } : {}),
    }));
}

/** A room's display name; "Room N" for a number with no room, "No room" for none. */
export function roomName(rooms: ScheduleRoom[], number: unknown): string {
  if (number === null || number === undefined || number === "") return "No room";
  const n = Number(number);
  if (!Number.isFinite(n)) return "No room";
  return rooms.find((r) => r.number === n)?.name ?? `Room ${n}`;
}

/**
 * Rooms a class may be booked into: switched-on rooms, plus `keep` — the room
 * an edited class is already in — so editing an old class never silently moves
 * it out of a room that has since been switched off.
 */
export function bookableRooms(rooms: ScheduleRoom[], keep?: unknown): ScheduleRoom[] {
  const kept = Number(keep);
  return rooms.filter((r) => r.active || (Number.isFinite(kept) && r.number === kept));
}

export function useScheduleRooms(options: { usage?: boolean } = {}) {
  const { usage = false } = options;
  const [rooms, setRooms] = useState<ScheduleRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch(`/schedule/rooms${usage ? "?usage=1" : ""}`);
      const parsed = parseRooms(data);
      setRooms(parsed.length ? parsed : FALLBACK_SCHEDULE_ROOMS);
      setError(null);
    } catch (err) {
      setRooms((prev) => (prev.length ? prev : FALLBACK_SCHEDULE_ROOMS));
      setError((err as Error).message || "Could not load rooms");
    } finally {
      setLoading(false);
    }
  }, [usage]);

  useEffect(() => {
    load();
  }, [load]);

  return { rooms, loading, error, reload: load };
}
