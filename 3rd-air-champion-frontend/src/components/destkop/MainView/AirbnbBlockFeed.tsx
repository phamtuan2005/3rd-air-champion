import { useEffect, useState } from "react";
import { fetchBlockFeedAddresses } from "../../../util/calendarExportOperations";

// Under the Block AirBnB list: the addresses that make the list unneeded
// (host, 2026-12-24). Pasted once into each AirBnB listing's "Import
// calendar", they have AirBnB block every night booked outside it, the
// server's own bookings included, which never raised the hand reminder. Once
// AirBnB has a night blocked, it is gone from the list above by itself: the
// sync reads AirBnB's block back.

const AirbnbBlockFeed = ({ token }: { token: string }) => {
  const [rooms, setRooms] = useState<{ room: string; url: string }[] | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    let live = true;
    fetchBlockFeedAddresses(token)
      .then((r) => live && setRooms(r))
      .catch(() => live && setError("The addresses did not load. Close this and open it again."));
    return () => {
      live = false;
    };
  }, [token]);

  const copy = (room: string, url: string) =>
    navigator.clipboard?.writeText(url).then(
      () => setCopied(room),
      () => setCopied(""),
    );

  return (
    <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
      <p className="text-sm font-bold text-emerald-900">Let AirBnB block these by itself</p>
      <p className="mt-1 text-xs text-emerald-800">
        Once for each room: on AirBnB open the listing, then Availability, Connect calendars, Import calendar.
        Paste the room's address and name it TiMag. AirBnB then blocks every night booked here, and checks
        again every few hours. A booking for tonight or tomorrow: still block it by hand.
      </p>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      {!rooms && !error && <p className="mt-2 text-xs text-gray-400 animate-pulse">Loading…</p>}
      <div className="mt-2 flex flex-col gap-2">
        {rooms?.map((r) => (
          <div key={r.url} className="flex items-center gap-2">
            <span className="w-14 shrink-0 text-xs font-semibold text-gray-800">{r.room}</span>
            <code className="min-w-0 flex-1 truncate rounded-md bg-white px-2 py-1 text-[10px] text-gray-700">{r.url}</code>
            <button
              type="button"
              onClick={() => copy(r.room, r.url)}
              className="shrink-0 rounded-lg border border-emerald-300 bg-white px-2 py-1 text-xs font-semibold text-emerald-800"
            >
              {copied === r.room ? "Copied" : "Copy"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

export default AirbnbBlockFeed;
