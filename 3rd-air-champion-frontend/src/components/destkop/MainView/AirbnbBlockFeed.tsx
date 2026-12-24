import { useState } from "react";
import { BlockFeedRoom, fetchBlockFeedAddresses, markAirbnbRefreshed } from "../../../util/calendarExportOperations";

// Under the Block AirBnB list: the addresses that make the list unneeded
// (host, 2026-12-24). Pasted once into each AirBnB listing's "Import
// calendar", they have AirBnB block every night booked outside it, the
// server's own bookings included, which never raised the hand reminder. Once
// AirBnB has a night blocked, it is gone from the list above by itself: the
// sync reads AirBnB's block back.

// Each room's box: AirBnB reads these links every few hours, too slow for a
// night that is tonight or tomorrow. Then the box is empty and says to tap
// Refresh on AirBnB; ticked, it stays ticked until another such night is
// taken in that room (host, 2026-12-24).
const AirbnbBlockFeed = ({
  token,
  rooms,
  setRooms,
  loadError,
}: {
  token: string;
  /** Loaded by the Block AirBnB window, which shows the count on the tab. */
  rooms: BlockFeedRoom[] | null;
  setRooms: (r: BlockFeedRoom[]) => void;
  loadError: string;
}) => {
  const [saveError, setError] = useState("");
  const error = saveError || loadError;
  const [copied, setCopied] = useState("");
  const [ticking, setTicking] = useState("");

  const tick = async (r: BlockFeedRoom) => {
    setTicking(r.id);
    setError("");
    try {
      await markAirbnbRefreshed(r.id, token);
      setRooms(await fetchBlockFeedAddresses(token));
    } catch {
      setError("That did not save. Try again in a moment.");
    } finally {
      setTicking("");
    }
  };


  const copy = (room: string, url: string) =>
    navigator.clipboard?.writeText(url).then(
      () => setCopied(room),
      () => setCopied(""),
    );

  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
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
          <div key={r.url} className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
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
            {r.soon && (
              <label
                className={`ml-16 flex items-center gap-2 rounded-md px-2 py-1 text-xs font-semibold ${
                  r.refreshed ? "text-emerald-800" : "bg-amber-100 text-amber-900"
                }`}
              >
                <input
                  type="checkbox"
                  checked={r.refreshed}
                  disabled={r.refreshed || ticking === r.id}
                  onChange={() => tick(r)}
                  className="h-4 w-4 accent-emerald-600"
                />
                {r.refreshed ? "Refreshed on AirBnB" : "Tonight or tomorrow is booked: tap Refresh on AirBnB, then tick"}
              </label>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default AirbnbBlockFeed;
