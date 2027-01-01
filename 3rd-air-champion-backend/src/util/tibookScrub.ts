// What TiBook's own login may read, and nothing more (2026-12-20).
//
// TiBook reads the house through the same routes TiMag uses, on a token the
// server gives to anyone who asks (/auth/tibook), so its token is in every
// visitor's browser. Before this, what those routes sent back went to
// every visitor too: the main door code, each room's code, the street address,
// every guest's name, phone, email, notes and price, and every booking
// request's name and phone. TiBook draws none of that; it needs which rooms
// are taken on which nights, the rooms' public facts and the host's public
// face. Each list below is what TiBook reads, as an allowlist, so a field
// added to the house later starts out kept back rather than quietly shown.
//
// A guest's own codes and the address still reach that guest: they come with
// the guest's own stays (/booking-request/get/guest/calendar, util/stayCodes).

const pick = (o: any, keys: readonly string[]) => {
  if (!o || typeof o !== "object") return o;
  const out: Record<string, unknown> = {};
  for (const k of keys) if (k in o) out[k] = o[k];
  return out;
};

// The host as TiBook shows them: a name and phone to text, the house rules and
// cancellation terms, and the AirBnB standing on the hero card. Not the door
// code, the address, the email, the AirBnB calendar links or the guest list.
export const TIBOOK_HOST_FIELDS = [
  "id",
  "name",
  "phone",
  "calendar",
  "houseRules",
  "cancellationFullRefundDays",
  "cancellationHalfRefundDays",
  "airbnbName",
  "airbnbRating",
  "airbnbReviewCount",
  "reviewsFromRecord",
  "airbnbReviewsUrl",
  "airbnbProfileUrl",
  "cohostProfileUrls",
  "airbnbSuperhost",
  "highlights",
  "licenseNumber",
] as const;

// A room as its public page shows it. roomCode is the room's door code
// (util/roomFactsData) and checkInInstructions are written around the codes.
//
// peakPrice is the Mon-Thu rate (util/airbnbPrice), as public as price: the
// public API gives both. It was missing here the day weekday prices began, so
// TiBook only ever got the Fri-Sun rate and showed Queen at $68 on nights that
// are booked at $85 (host, 2026-12-31). What the host typed from AirBnB
// (airbnbPrice, airbnbPeakPrice) is his own and stays out.
export const TIBOOK_ROOM_FIELDS = ["id", "name", "price", "peakPrice", "color", "active", "photos", "airbnbUrl"] as const;

export const scrubHost = (host: any) => pick(host, TIBOOK_HOST_FIELDS);

export const scrubRooms = (rooms: any) =>
  Array.isArray(rooms) ? rooms.map((r) => pick(r, TIBOOK_ROOM_FIELDS)) : rooms;

// A night as TiBook's calendar paints it: which rooms are booked, held or
// blocked. The booking keeps its room and its span, never the guest, the price
// or the notes; the calendar bar is labelled with the room's name.
export const scrubDays = (days: any) =>
  Array.isArray(days)
    ? days.map((d) => ({
        id: d?.id,
        calendar: d?.calendar,
        date: d?.date,
        isAirBnB: d?.isAirBnB,
        isBlocked: d?.isBlocked,
        blockedRooms: (d?.blockedRooms ?? []).map((r: any) => pick(r, ["id", "name", "color"])),
        bookings: (d?.bookings ?? []).map((b: any) => ({
          id: b?.id,
          room: pick(b?.room, ["id", "name", "color"]),
          duration: b?.duration,
          startDate: b?.startDate,
          endDate: b?.endDate,
          reserved: b?.reserved,
        })),
      }))
    : days;

// Booking requests: TiBook counts the unpaid holds as taken (heldNightsOf in
// routes/TiBook.tsx). The name, phone and notes are the host's.
export const scrubBookingRequests = (requests: any) =>
  Array.isArray(requests)
    ? requests.map((r) => pick(r, ["id", "host", "date", "room", "duration", "status"]))
    : requests;

/** For a TiBook login, the scrubber for what this route sends back; null when TiBook may not call it at all. */
export const tibookReadScrubber = (method: string, path: string): ((body: any) => any) | null => {
  const route = `${method.toUpperCase()} ${path.replace(/\/+$/, "")}`;
  switch (route) {
    case "POST /host/get/one":
      return scrubHost;
    case "POST /room/get/host":
      return scrubRooms;
    case "GET /day/available-rooms":
      return scrubRooms;
    case "POST /day/get/host":
      return scrubDays;
    // Tonight's prices, which TiBook's public API already gives anyone.
    case "POST /last-minute-deal/list":
      return (body) => body;
    default:
      return null;
  }
};
