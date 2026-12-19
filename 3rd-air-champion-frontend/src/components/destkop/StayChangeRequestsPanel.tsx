import { useState } from "react";
import { addDays, format, parseISO, formatDistanceToNow } from "date-fns";
import { roomType } from "../../util/types/roomType";
import { dayType } from "../../util/types/dayType";
import { HostStayChangeRequest, setHostStayChangeStatus } from "../../util/stayChangeOperations";
import { takenNights } from "../../util/stayChange";
import RoomBadge from "../shared/RoomBadge";

// TiMag: guests asking, from TiBook's Your Bookings, to move or cancel a stay.
// Each one also arrived in the guest's chat thread in the inbox; this is the
// list to work through, with what the chat cannot tell at a glance — whether
// the new nights are free, and whether the old stay is still on the calendar.
//
// A CANCEL marked done takes the stay off the calendar (the backend does it,
// route/stayChangeHostRoute). It used to only mark the request: the host
// pressed "Cancelled — done" as the cancel, and the stay stayed booked until
// they unbooked it by hand (2026-12-18). A MOVE is still done on the calendar
// by the host, since the new nights may need another room. Refunds and the
// reply in the chat stay the host's; a decline only tells TiBook to stop
// showing the guest "requested".

const span = (first: string, nights: number) =>
  `${format(parseISO(first), "EEE MMM d")} – ${format(addDays(parseISO(first), nights), "EEE MMM d")} · ${nights} night${nights === 1 ? "" : "s"}`;

const digits = (s: string) => s.replace(/\D/g, "");

interface Props {
  token: string;
  requests: HostStayChangeRequest[];
  loading: boolean;
  rooms: roomType[];
  monthMap: Map<string, dayType>;
  onChanged: (id: string, status: HostStayChangeRequest["status"]) => void;
  // A cancel marked done has just unbooked the stay: the calendar must reload.
  onCalendarChanged?: () => void;
}

const StayChangeRequestsPanel = ({ token, requests, loading, rooms, monthMap, onChanged, onCalendarChanged }: Props) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const roomOf = (id: string) => rooms.find((r) => r.id === id);

  // Free for this room on this night by the calendar: no booking in it, not
  // blocked for the room or the whole day.
  const freeOn = (night: string, roomId: string) => {
    const day = monthMap.get(night);
    if (!day) return true;
    if (day.isBlocked) return false;
    if (day.bookings.some((b) => b.room?.id === roomId)) return false;
    return !(day.blockedRooms ?? []).some((r) => r?.id === roomId);
  };

  // The guest's stay still sits on the calendar on its first night. When it
  // does not, the host has probably already moved or cancelled it and only
  // the marking is left.
  const stillBooked = (r: HostStayChangeRequest) =>
    !!monthMap.get(r.stayDate)?.bookings.some(
      (b) => b.room?.id === r.room && digits(b.guest?.phone ?? "") === digits(r.guestPhone)
    );

  const mark = async (r: HostStayChangeRequest, status: "pending" | "done" | "declined") => {
    setBusy(r.id);
    setError("");
    try {
      await setHostStayChangeStatus(r.id, status, token);
      onChanged(r.id, status);
      if (status === "done" && r.kind === "cancel") onCalendarChanged?.();
    } catch {
      setError("Could not save that. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <p className="text-sm text-gray-500 text-center py-8">Loading...</p>;
  if (requests.length === 0)
    return (
      <p className="text-sm text-gray-500 text-center py-8">
        No change or cancellation requests. Guests send them from Your Bookings in TiBook.
      </p>
    );

  const pending = requests.filter((r) => r.status === "pending");
  const answered = requests.filter((r) => r.status !== "pending");

  const card = (r: HostStayChangeRequest) => {
    const room = roomOf(r.room);
    const taken =
      r.kind === "reschedule" ? takenNights(r.newDate, r.newDuration, r.stayDate, r.duration, (n) => freeOn(n, r.room)) : [];
    const onCalendar = stillBooked(r);
    return (
      <div key={r.id} className="flex flex-col gap-1.5 rounded-lg border border-gray-200 bg-white p-3">
        <div className="flex items-center gap-2">
          <span
            className={`text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full ${
              r.kind === "cancel" ? "bg-red-100 text-red-600" : "bg-sky-100 text-sky-700"
            }`}
          >
            {r.kind === "cancel" ? "Cancel" : "Move"}
          </span>
          <span className="text-sm font-semibold text-gray-800 truncate">{r.guestName}</span>
          <span className="text-[11px] text-gray-400 shrink-0">{r.guestPhone}</span>
          <span className="ml-auto text-[11px] text-gray-400 shrink-0">
            {formatDistanceToNow(new Date(r.createdAt), { addSuffix: true })}
          </span>
        </div>

        <div className="flex items-center gap-2 text-sm text-gray-700">
          {room && <RoomBadge room={room} rooms={rooms} />}
          <span className={r.kind === "cancel" ? "line-through text-gray-500" : ""}>{span(r.stayDate, r.duration)}</span>
        </div>
        {r.kind === "reschedule" && (
          <div className="flex flex-col gap-0.5 text-sm">
            <span className="font-semibold text-sky-700">→ {span(r.newDate, r.newDuration)}</span>
            <span className={`text-xs ${taken.length ? "text-amber-700" : "text-green-700"}`}>
              {taken.length
                ? `${room?.name ?? "The room"} is taken on ${taken.map((n) => format(parseISO(n), "MMM d")).join(", ")} — another room, or a no.`
                : `${room?.name ?? "The room"} is free on the new nights.`}
            </span>
          </div>
        )}
        {r.note && <p className="text-xs italic text-gray-500 whitespace-pre-wrap">“{r.note}”</p>}

        {r.status === "pending" ? (
          <>
            {!onCalendar && (
              <p className="text-xs text-gray-500">The original stay is no longer on the calendar — if you've already handled it, mark it done.</p>
            )}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={busy === r.id}
                onClick={() => mark(r, "done")}
                className="rounded bg-green-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-50"
              >
                {r.kind === "cancel" ? (onCalendar ? "Cancel the stay" : "Cancelled — done") : "Moved — done"}
              </button>
              <button
                type="button"
                disabled={busy === r.id}
                onClick={() => mark(r, "declined")}
                className="rounded border border-gray-300 px-2.5 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-50"
              >
                Decline
              </button>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-2 pt-1 text-xs">
            <span className={r.status === "done" ? "font-semibold text-green-700" : "font-semibold text-gray-500"}>
              {r.status === "done" ? "Done" : "Declined"}
            </span>
            <button
              type="button"
              disabled={busy === r.id}
              onClick={() => mark(r, "pending")}
              className="text-gray-400 hover:text-gray-700 hover:underline disabled:opacity-50"
            >
              Reopen
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-gray-500">
        Cancel the stay here and it comes off the calendar. Move a stay on the calendar, then mark it moved here. Reply in
        the guest's chat either way — TiBook shows the guest "requested" until you answer.
      </p>
      {error && <p className="text-xs text-red-500">{error}</p>}
      {pending.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-bold text-amber-600 uppercase tracking-wider">Waiting ({pending.length})</h3>
          {pending.map(card)}
        </div>
      )}
      {answered.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Answered, last 30 days</h3>
          {answered.map(card)}
        </div>
      )}
    </div>
  );
};

export default StayChangeRequestsPanel;
