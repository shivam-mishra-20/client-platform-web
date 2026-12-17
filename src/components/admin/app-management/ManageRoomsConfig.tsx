"use client";
/**
 * Manage Rooms — rename, add, switch off, reorder or remove the rooms classes
 * are scheduled into. Sits next to "Manage Time Slots" on the Schedule page.
 *
 * Each room keeps a permanent number (shown as a small "#4" tag); only its name
 * changes. So renaming "Room 4" to "Physics Lab" moves no classes — every class
 * booked into #4 is now in "Physics Lab". A room with classes cannot be
 * removed, only switched off; the server enforces the same rule.
 *
 * A room can also have short names: what the daily sheet calls it ("P2",
 * "staff room-P"). They are how an imported class finds its room.
 */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import { Modal } from "@/components/ui/modal";
import AliasEditor from "./AliasEditor";
import { parseRooms, type ScheduleRoom } from "@/lib/schedule/rooms";

interface DraftRoom {
  /** Stable React key; new rooms have no number until saved. */
  key: string;
  number?: number;
  name: string;
  capacity: number;
  active: boolean;
  aliases: string[];
  classCount: number;
}

interface ManageRoomsConfigProps {
  onRoomsUpdated: () => void;
}

function toDraft(room: ScheduleRoom): DraftRoom {
  return {
    key: `room-${room.number}`,
    number: room.number,
    name: room.name,
    capacity: room.capacity,
    active: room.active,
    aliases: room.aliases,
    classCount: room.classCount ?? 0,
  };
}

export default function ManageRoomsConfig({ onRoomsUpdated }: ManageRoomsConfigProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [rooms, setRooms] = useState<DraftRoom[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [newKey, setNewKey] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await apiFetch("/schedule/rooms?usage=1");
        if (!cancelled) setRooms(parseRooms(data).map(toDraft));
      } catch (err) {
        if (!cancelled) setError((err as Error).message || "Could not load rooms.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const update = (index: number, patch: Partial<DraftRoom>) =>
    setRooms((prev) => prev.map((room, i) => (i === index ? { ...room, ...patch } : room)));

  const move = (index: number, delta: number) =>
    setRooms((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const addRoom = () => {
    setRooms((prev) => [...prev, { key: `new-${newKey}`, name: "", capacity: 0, active: true, aliases: [], classCount: 0 }]);
    setNewKey((k) => k + 1);
  };

  const removeRoom = (index: number) => setRooms((prev) => prev.filter((_, i) => i !== index));

  const handleSave = async () => {
    setError("");
    const names = new Set<string>();
    for (const room of rooms) {
      const name = room.name.trim();
      if (!name) return setError("Every room needs a name.");
      const key = name.toLowerCase();
      if (names.has(key)) return setError(`Two rooms are called "${name}". Room names must be different.`);
      names.add(key);
    }
    if (!rooms.some((room) => room.active)) return setError("Keep at least one room switched on.");

    setSaving(true);
    try {
      await apiFetch("/schedule/rooms", {
        method: "PUT",
        body: JSON.stringify({
          rooms: rooms.map((room) => ({
            ...(room.number ? { number: room.number } : {}),
            name: room.name.trim(),
            capacity: room.capacity,
            active: room.active,
            aliases: room.aliases,
          })),
        }),
      });
      toast.success("Rooms saved");
      setIsOpen(false);
      onRoomsUpdated();
    } catch (err) {
      setError((err as Error).message || "Could not save rooms.");
    } finally {
      setSaving(false);
    }
  };

  const activeCount = rooms.filter((room) => room.active).length;

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 px-4 py-2.5 rounded-lg text-sm font-semibold flex items-center gap-2 shadow-sm transition-all duration-200"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21m-3.75 3.75h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008z" />
        </svg>
        Manage Rooms
      </button>

      <Modal
        open={isOpen}
        onOpenChange={(open) => {
          if (!saving) setIsOpen(open);
        }}
        title="Manage Rooms"
        description="Rename rooms, add new ones, or switch off rooms you no longer use. Renaming a room keeps every class booked in it."
        wide
        footer={
          <>
            <button
              onClick={() => setIsOpen(false)}
              disabled={saving}
              className="px-4 py-2 bg-white border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving || loading}
              className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Rooms"}
            </button>
          </>
        }
      >
        {loading ? (
          <div className="py-12 flex justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600"></div>
          </div>
        ) : (
          <div className="py-2 space-y-3">
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700 font-medium">{error}</div>
            )}

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                {rooms.length} room{rooms.length === 1 ? "" : "s"} · {activeCount} in use for scheduling
              </span>
              <button
                onClick={addRoom}
                className="text-xs bg-emerald-100 text-emerald-700 px-3 py-1.5 rounded hover:bg-emerald-200 font-semibold transition-colors"
              >
                + Add Room
              </button>
            </div>

            <div className="hidden sm:grid grid-cols-[auto_1fr_6rem_auto_auto] gap-2 px-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <span className="w-14">Order</span>
              <span>Room name</span>
              <span>Seats</span>
              <span className="w-24 text-center">Available</span>
              <span className="w-20 text-right"> </span>
            </div>

            <div className="space-y-2 max-h-[50vh] overflow-y-auto pr-1">
              {rooms.map((room, index) => {
                const inUse = room.classCount > 0;
                return (
                  <div
                    key={room.key}
                    className={`grid grid-cols-1 sm:grid-cols-[auto_1fr_6rem_auto_auto] gap-2 items-center p-2 rounded-lg border shadow-sm ${
                      room.active ? "bg-white border-slate-200" : "bg-slate-50 border-slate-200 opacity-80"
                    }`}
                  >
                    <div className="flex items-center gap-1 w-14">
                      <button
                        type="button"
                        onClick={() => move(index, -1)}
                        disabled={index === 0}
                        className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                        title="Move up"
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        onClick={() => move(index, 1)}
                        disabled={index === rooms.length - 1}
                        className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                        title="Move down"
                      >
                        ▼
                      </button>
                    </div>

                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="shrink-0 text-[10px] font-mono text-slate-400 bg-slate-100 rounded px-1.5 py-0.5"
                        title={room.number ? "Permanent room number — stays the same when you rename the room" : "Gets a number when you save"}
                      >
                        {room.number ? `#${room.number}` : "new"}
                      </span>
                      <input
                        type="text"
                        value={room.name}
                        maxLength={40}
                        placeholder="e.g. Room 12, Physics Lab, Hall A"
                        onChange={(e) => update(index, { name: e.target.value })}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded text-sm focus:ring-1 focus:ring-emerald-500"
                      />
                      {inUse && (
                        <span className="shrink-0 text-[10px] font-semibold text-emerald-700 bg-emerald-50 rounded-full px-2 py-0.5" title="Live classes booked in this room">
                          {room.classCount} class{room.classCount === 1 ? "" : "es"}
                        </span>
                      )}
                    </div>

                    <input
                      type="number"
                      min={0}
                      value={room.capacity || ""}
                      placeholder="—"
                      onChange={(e) => update(index, { capacity: Math.max(0, Number(e.target.value) || 0) })}
                      className="px-2 py-1.5 border border-slate-300 rounded text-sm focus:ring-1 focus:ring-emerald-500 w-full"
                      title="Seats (optional)"
                    />

                    <label className="w-24 flex items-center justify-center gap-2 text-xs text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={room.active}
                        onChange={(e) => update(index, { active: e.target.checked })}
                        className="h-4 w-4 accent-emerald-600"
                      />
                      {room.active ? "On" : "Off"}
                    </label>

                    <div className="w-20 text-right">
                      <button
                        type="button"
                        onClick={() => removeRoom(index)}
                        disabled={inUse}
                        className="text-xs font-semibold text-red-500 hover:text-red-700 disabled:text-slate-300 disabled:cursor-not-allowed"
                        title={inUse ? "Classes are booked here — switch the room off instead, or move those classes first" : "Remove room"}
                      >
                        Remove
                      </button>
                    </div>

                    <div className="sm:col-start-2 sm:col-span-4 flex items-start gap-2 min-w-0">
                      <span className="shrink-0 pt-1 text-[11px] font-medium text-slate-500">Short names</span>
                      <AliasEditor
                        aliases={room.aliases}
                        of={room.name || "this room"}
                        placeholder="e.g. P2"
                        disabled={saving}
                        onAdd={(alias) => update(index, { aliases: [...room.aliases, alias] })}
                        onRemove={(alias) => update(index, { aliases: room.aliases.filter((a) => a !== alias) })}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              <strong>Short names</strong> are what the daily sheet calls a room, like P2 or staff room-P. Importing a sheet
              uses them to find the room. A plain number, like 2, already means room #2.
              <br />
              <strong>Off</strong> rooms are hidden when adding classes but keep their name on existing classes.
              The student/teacher app shows the new names once it is updated; until then it shows the room&apos;s number.
            </p>
          </div>
        )}
      </Modal>
    </>
  );
}
