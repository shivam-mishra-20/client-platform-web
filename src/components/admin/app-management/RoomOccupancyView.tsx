"use client";
/**
 * Room Occupancy — which rooms are occupied and which are vacant, slot by slot,
 * for one date. A tab on the Schedule page.
 *
 * Read-only. Data: `GET /schedule/room-occupancy?date=YYYY-MM-DD` (an IST
 * date: that date's daily schedule if it has one, else the weekly classes for
 * the weekday — the same rule as every schedule view), laid against the time
 * slots the page is currently showing. The last row names the rooms free in
 * each slot.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import { addDays, formatDateKey, todayKey } from "@/lib/istDate";
import { daySourceLabel } from "@/lib/schedule/dayView";
import {
  buildOccupancyGrid,
  currentSlotIndex,
  type OccupancyCell,
  type OccupancySession,
  type OccupancySlot,
  type RoomOccupancyPayload,
} from "@/lib/schedule/roomOccupancy";
import { parseRooms } from "@/lib/schedule/rooms";

interface RoomOccupancyViewProps {
  slots: OccupancySlot[];
  /** The IST date shown, "YYYY-MM-DD". */
  dateKey: string;
  onDateChange: (dateKey: string) => void;
  classLabel: (key: string) => string;
  instituteName: string;
  /** Bump to refetch (e.g. after rooms are saved). */
  refreshKey?: number;
}

function sessionLine(s: OccupancySession, classLabel: (key: string) => string): string {
  const who = [classLabel(s.classLevel), s.batches.join(", ")].filter(Boolean).join(" · ");
  return `${s.kind === "exam" ? "Test: " : ""}${s.subject} — ${who}${s.teacherName ? ` — ${s.teacherName}` : ""}`;
}

function cellTitle(cell: OccupancyCell, classLabel: (key: string) => string): string {
  if (cell.status === "vacant") return "Vacant";
  const lines = cell.sessions.map((s) => `${s.start}–${s.end}  ${sessionLine(s, classLabel)}`);
  return cell.status === "clash" ? `CLASH — two classes in this room:\n${lines.join("\n")}` : lines.join("\n");
}

export default function RoomOccupancyView({
  slots,
  dateKey,
  onDateChange,
  classLabel,
  instituteName,
  refreshKey = 0,
}: RoomOccupancyViewProps) {
  const [payload, setPayload] = useState<RoomOccupancyPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = (await apiFetch(`/schedule/room-occupancy?date=${dateKey}`)) as RoomOccupancyPayload;
      setPayload({
        ...data,
        rooms: parseRooms(data?.rooms),
        sessions: Array.isArray(data?.sessions) ? data.sessions : [],
      });
    } catch (err) {
      setPayload(null);
      setError((err as Error).message || "Could not load room occupancy.");
    } finally {
      setLoading(false);
    }
  }, [dateKey]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const grid = useMemo(() => (payload ? buildOccupancyGrid(payload, slots) : null), [payload, slots]);
  const nowIndex = useMemo(() => currentSlotIndex(slots, dateKey), [slots, dateKey]);

  const shiftDay = (days: number) => onDateChange(addDays(dateKey, days));

  const dateLabel = formatDateKey(dateKey, "en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const exportToExcel = async () => {
    if (!grid || !payload) return;
    setExporting(true);
    try {
      const ExcelJS = (await import("exceljs")).default;
      const { saveAs } = await import("file-saver");
      const wb = new ExcelJS.Workbook();
      wb.creator = instituteName;
      wb.created = new Date();

      const fill = (argb: string) => ({ type: "pattern", pattern: "solid", fgColor: { argb } }) as import("exceljs").Fill;
      const border = { style: "thin", color: { argb: "FFE2E8F0" } } as const;
      const boxed = { top: border, left: border, bottom: border, right: border } as Partial<import("exceljs").Borders>;

      // ── Sheet 1: the grid ───────────────────────────────────────────────
      const ws = wb.addWorksheet("Room Occupancy", {
        pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1 },
        views: [{ state: "frozen", xSplit: 1, ySplit: 4 }],
      });
      const totalCols = slots.length + 3;
      ws.getColumn(1).width = 22;
      slots.forEach((_, i) => (ws.getColumn(i + 2).width = 26));
      ws.getColumn(slots.length + 2).width = 11;
      ws.getColumn(slots.length + 3).width = 11;

      const banner = (text: string, size: number, argb: string, color = "FFFFFFFF") => {
        const row = ws.addRow([text]);
        ws.mergeCells(row.number, 1, row.number, totalCols);
        const cell = ws.getCell(row.number, 1);
        cell.font = { bold: true, size, color: { argb: color } };
        cell.fill = fill(argb);
        cell.alignment = { horizontal: "center", vertical: "middle" };
        row.height = size * 2;
      };
      banner(instituteName.toUpperCase(), 16, "FF0F172A");
      banner(`ROOM OCCUPANCY — ${dateLabel}`, 12, "FF059669");
      banner(
        `${grid.summary.rooms} rooms · ${grid.summary.occupied} occupied / ${grid.summary.vacant} vacant room-slots · ${grid.summary.utilisation}% used` +
          (payload.holiday ? ` · Holiday: ${payload.holiday.name}` : ""),
        9,
        "FFD1FAE5",
        "FF0F172A"
      );

      const header = ws.addRow(["Room", ...slots.map((s) => s.label), "Occupied", "Vacant"]);
      header.height = 30;
      header.eachCell((cell) => {
        cell.font = { bold: true, size: 9, color: { argb: "FF0F172A" } };
        cell.fill = fill("FFF1F5F9");
        cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
        cell.border = boxed;
      });

      for (const row of grid.rows) {
        const values = [
          row.note ? `${row.label} (${row.note})` : row.label,
          ...row.cells.map((cell) =>
            cell.status === "vacant"
              ? "Vacant"
              : `${cell.status === "clash" ? "CLASH: " : ""}${cell.sessions.map((s) => sessionLine(s, classLabel)).join("\n")}`
          ),
          row.occupied,
          row.vacant,
        ];
        const xr = ws.addRow(values);
        xr.height = Math.max(30, 15 * Math.max(1, ...row.cells.map((c) => c.sessions.length)) + 12);
        xr.eachCell({ includeEmpty: true }, (cell, col) => {
          cell.border = boxed;
          cell.alignment = { vertical: "middle", horizontal: col === 1 ? "left" : "center", wrapText: true };
          cell.font = { size: 9 };
          if (col === 1) cell.font = { bold: true, size: 10 };
          const slotCell = row.cells[col - 2];
          if (slotCell) {
            if (slotCell.status === "vacant") {
              cell.fill = fill("FFF0FDF4");
              cell.font = { size: 9, italic: true, color: { argb: "FF15803D" } };
            } else if (slotCell.status === "clash") {
              cell.fill = fill("FFFEE2E2");
              cell.font = { size: 9, bold: true, color: { argb: "FFB91C1C" } };
            } else {
              cell.fill = fill("FFFEF3C7");
            }
          }
        });
      }

      const freeRow = ws.addRow(["Free rooms", ...grid.freeBySlot.map((free) => free.length), "", ""]);
      freeRow.eachCell({ includeEmpty: true }, (cell) => {
        cell.font = { bold: true, size: 9, color: { argb: "FF15803D" } };
        cell.fill = fill("FFF0FDF4");
        cell.alignment = { horizontal: "center", vertical: "middle" };
        cell.border = boxed;
      });

      // ── Sheet 2: vacant rooms by slot ───────────────────────────────────
      const free = wb.addWorksheet("Vacant Rooms by Slot");
      free.columns = [
        { header: "Time slot", key: "slot", width: 24 },
        { header: "Vacant", key: "count", width: 10 },
        { header: "Vacant rooms", key: "rooms", width: 80 },
      ];
      slots.forEach((slot, i) =>
        free.addRow({ slot: slot.label, count: grid.freeBySlot[i].length, rooms: grid.freeBySlot[i].map((r) => r.name).join(", ") || "—" })
      );
      free.getRow(1).font = { bold: true };

      // ── Sheet 3: every class, by room ───────────────────────────────────
      const list = wb.addWorksheet("Classes by Room");
      list.columns = [
        { header: "Room", key: "room", width: 22 },
        { header: "From", key: "start", width: 8 },
        { header: "To", key: "end", width: 8 },
        { header: "Subject", key: "subject", width: 24 },
        { header: "Class", key: "classLevel", width: 14 },
        { header: "Batches", key: "batches", width: 26 },
        { header: "Teacher", key: "teacher", width: 22 },
        { header: "Type", key: "type", width: 10 },
        { header: "Clash", key: "clash", width: 8 },
      ];
      const nameOf = (n: number | null) =>
        n === null ? "No room set" : payload.rooms.find((r) => r.number === n)?.name ?? `Room ${n}`;
      for (const s of payload.sessions) {
        list.addRow({
          room: nameOf(s.roomNumber),
          start: s.start,
          end: s.end,
          subject: s.kind === "exam" ? `Test: ${s.subject}` : s.subject,
          classLevel: classLabel(s.classLevel),
          batches: s.batches.join(", "),
          teacher: s.teacherName,
          type: s.scheduleType === "custom" ? "Custom" : "Weekly",
          clash: s.clash ? "Yes" : "",
        });
      }
      list.getRow(1).font = { bold: true };

      const buffer = await wb.xlsx.writeBuffer();
      saveAs(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `Room_Occupancy_${dateKey}.xlsx`);
    } catch (err) {
      console.error("Room occupancy export failed:", err);
      toast.error("Could not export room occupancy");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex flex-wrap gap-4 p-4 bg-white rounded-xl border border-slate-200 items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="bg-slate-50 p-1 rounded-lg border border-slate-200 flex items-center">
            <button onClick={() => shiftDay(-1)} className="p-2 hover:bg-white rounded shadow-sm transition-colors text-slate-600" title="Previous day">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
            </button>
            <div className="px-4 text-center min-w-[200px]">
              <p className="text-sm font-semibold text-slate-800">{dateLabel}</p>
            </div>
            <button onClick={() => shiftDay(1)} className="p-2 hover:bg-white rounded shadow-sm transition-colors text-slate-600" title="Next day">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
              </svg>
            </button>
          </div>
          <button onClick={() => onDateChange(todayKey())} className="text-sm text-emerald-600 font-medium hover:text-emerald-700 underline">
            Jump to Today
          </button>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={load}
            disabled={loading}
            className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 px-4 py-2.5 rounded-lg text-sm font-semibold shadow-sm disabled:opacity-50"
          >
            Refresh
          </button>
          <button
            onClick={exportToExcel}
            disabled={!grid || exporting}
            className="bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 px-4 py-2.5 rounded-lg text-sm font-semibold flex items-center gap-2 shadow-sm hover:shadow-md transition-all duration-200 disabled:opacity-50"
            title="Export occupied / vacant report as Excel"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
            </svg>
            {exporting ? "Exporting…" : "Export Excel"}
          </button>
        </div>
      </div>

      {error && <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700 font-medium">{error}</div>}

      {payload?.day && <p className="text-sm font-medium text-slate-600">{daySourceLabel(payload.day)}</p>}

      {payload?.holiday && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-800">
          <strong>{payload.holiday.name}</strong> — this date is marked as a holiday. Any classes still scheduled are shown below.
        </div>
      )}

      {loading && !grid ? (
        <div className="py-16 flex justify-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-600"></div>
        </div>
      ) : grid ? (
        <>
          {/* Summary */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "Rooms available", value: String(grid.summary.rooms), tone: "text-slate-900" },
              { label: "Occupied slots", value: String(grid.summary.occupied), tone: "text-amber-700" },
              { label: "Vacant slots", value: String(grid.summary.vacant), tone: "text-emerald-700" },
              { label: "Rooms in use", value: `${grid.summary.utilisation}%`, tone: "text-slate-900" },
            ].map((card) => (
              <div key={card.label} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{card.label}</p>
                <p className={`text-2xl font-bold mt-1 ${card.tone}`}>{card.value}</p>
              </div>
            ))}
          </div>

          {grid.summary.clashCells > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
              <strong>{grid.summary.clashCells}</strong> slot{grid.summary.clashCells === 1 ? " has" : "s have"} two different classes in the same
              room (marked red below).
            </div>
          )}
          {/* A class may have no room, so this is for information only. */}
          {grid.summary.withoutRoom > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-800">
              <strong>{grid.summary.withoutRoom}</strong> class{grid.summary.withoutRoom === 1 ? " has" : "es have"} no room set.
            </div>
          )}

          {grid.summary.outsideSlots > 0 && (
            <div className="bg-sky-50 border border-sky-200 rounded-lg px-4 py-3 text-sm text-sky-800">
              <strong>{grid.summary.outsideSlots}</strong> class{grid.summary.outsideSlots === 1 ? " is" : "es are"} outside the time
              slots shown. Choose <strong>All Slots</strong> in Time Slots above to include {grid.summary.outsideSlots === 1 ? "it" : "them"}.
            </div>
          )}

          {nowIndex >= 0 && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 text-sm text-emerald-900">
              <strong>Vacant right now ({slots[nowIndex].label}):</strong>{" "}
              {grid.freeBySlot[nowIndex].length ? grid.freeBySlot[nowIndex].map((r) => r.name).join(", ") : "none — every room is in use"}
            </div>
          )}

          {slots.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500">
              No time slots in this view. Pick another time slot range above.
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider w-48 sticky left-0 bg-slate-50 z-10 border-r border-slate-200">
                        Room
                      </th>
                      {slots.map((slot, i) => (
                        <th
                          key={slot.start}
                          className={`px-2 py-3 text-center text-xs font-semibold border-r border-slate-200 min-w-[130px] ${
                            i === nowIndex ? "bg-emerald-100 text-emerald-800" : "text-slate-500"
                          }`}
                        >
                          {slot.label}
                          {i === nowIndex && <span className="block text-[10px] font-bold">NOW</span>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {grid.rows.map((row) => (
                      <tr key={row.key} className={row.available ? "" : "bg-slate-50/60"}>
                        <td className="px-4 py-3 sticky left-0 bg-white border-r border-slate-200 z-10">
                          <div className="flex flex-col">
                            <span className="font-semibold text-slate-800 text-sm">{row.label}</span>
                            {row.note && <span className="text-[10px] text-slate-500">{row.note}</span>}
                            {row.available && (
                              <span className="text-[10px] text-slate-500 mt-0.5">
                                {row.occupied} occupied · {row.vacant} vacant
                              </span>
                            )}
                          </div>
                        </td>
                        {row.cells.map((cell, i) => (
                          <td key={slots[i].start} className="px-1 py-1 border-r border-slate-100 align-top" title={cellTitle(cell, classLabel)}>
                            {cell.status === "vacant" ? (
                              <div className="h-full min-h-[56px] rounded flex items-center justify-center text-[11px] font-medium text-emerald-700 bg-emerald-50/70 border border-dashed border-emerald-200">
                                Vacant
                              </div>
                            ) : (
                              <div
                                className={`min-h-[56px] rounded p-1.5 border border-l-4 space-y-1 ${
                                  cell.status === "clash" ? "bg-red-50 border-red-200 border-l-red-500" : "bg-amber-50 border-amber-200 border-l-amber-500"
                                }`}
                              >
                                {cell.status === "clash" && <p className="text-[9px] font-bold text-red-600 uppercase">Clash</p>}
                                {cell.sessions.map((s) => (
                                  <div key={s.ids.join("+")} className="leading-tight">
                                    <p className="font-semibold text-xs text-slate-800 truncate">
                                      {s.kind === "exam" && <span className="text-rose-700">Test: </span>}
                                      {s.subject}
                                    </p>
                                    <p className="text-[10px] text-slate-600 truncate">
                                      {[classLabel(s.classLevel), s.batches.join(", ")].filter(Boolean).join(" · ")}
                                    </p>
                                    <p className="text-[10px] text-slate-500 truncate">{s.teacherName}</p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                    <tr className="bg-emerald-50/60">
                      <td className="px-4 py-2 sticky left-0 bg-emerald-50 border-r border-slate-200 z-10 text-xs font-bold text-emerald-800 align-top">
                        Free rooms
                      </td>
                      {grid.freeBySlot.map((free, i) => (
                        <td
                          key={slots[i].start}
                          className="px-2 py-2 border-r border-slate-100 text-center text-xs text-emerald-800 align-top"
                        >
                          <span className="block font-bold">{free.length || "None"}</span>
                          {free.map((r) => r.name).join(", ")}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-emerald-100 border border-dashed border-emerald-300" /> Vacant
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-100 border border-amber-300" /> Occupied
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-red-100 border border-red-300" /> Clash (two classes, one room)
            </span>
            <span>Hover a cell for full details. Shows this date&apos;s daily schedule, or the weekly timetable when the date has none.</span>
          </div>
        </>
      ) : null}
    </div>
  );
}
