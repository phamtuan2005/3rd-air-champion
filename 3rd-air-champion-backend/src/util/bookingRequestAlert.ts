// What the host is told when a guest sends a booking request, in a phone
// notification (util/pushAlert) or a text from the host's own phone
// (route/reminderPhoneRoute, /request-alert). One wording for both, so the
// two never disagree about what came in.
//
// Why there is any alert at all: TiMag only showed a request once it was open
// and had asked the server. A guest asking for tonight could wait an hour for
// a host who simply had not looked (host, 2026-12-13: "we want to have some
// notification of new request coming even when TiMag runs in background").

export interface AlertRequest {
  guestName: string;
  /** First night. A Date at UTC midnight, or yyyy-MM-dd. */
  date: Date | string;
  duration: number;
  numberOfGuests: number;
  /** Room id, looked up in roomNames. */
  room: string;
  /** The server booked it by itself (util/autoBookRequest). */
  booked?: boolean;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Dates are keyed by UTC day (CLAUDE.md). Formatting through the server's own
// timezone would move a stay a day for a server east or west of UTC.
const dayLabel = (d: Date | string) => {
  const date = typeof d === "string" ? new Date(`${d.slice(0, 10)}T00:00:00Z`) : d;
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
};

const nights = (n: number) => `${n} night${n === 1 ? "" : "s"}`;

const stayLine = (r: AlertRequest, roomNames: Map<string, string>) =>
  `${roomNames.get(String(r.room)) ?? "a room"}, ${dayLabel(r.date)}, ${nights(r.duration)}`;

/**
 * One guest's request — or the several stays one form sends at once (TiBook
 * writes a request per stay in the cart) — as a single alert. Five alerts for
 * one guest pressing Send once would read as five guests.
 */
export const bookingRequestAlert = (requests: AlertRequest[], roomNames: Map<string, string>) => {
  const first = requests[0];
  const guests = Math.max(...requests.map((r) => r.numberOfGuests || 1));
  const who = `${first.guestName}${guests > 1 ? ` (${guests} guests)` : ""}`;
  const body =
    requests.length === 1
      ? `${who}: ${stayLine(first, roomNames)}`
      : `${who}, ${requests.length} stays: ${requests.map((r) => stayLine(r, roomNames)).join("; ")}`;
  // Booked by the server, every stay of it (host, 2026-12-17: auto accept, and
  // tell me). Said as done, so the host does not open TiMag to answer
  // something already answered; one stay it could not book makes the whole
  // alert a request again, because that one still needs the host.
  if (requests.every((r) => r.booked)) {
    return {
      title: "Booked automatically",
      body: `${body}. Confirmation goes out from your phone.`,
      text: `TiMag booked ${body}. The confirmation goes out from your phone.`,
    };
  }
  return {
    title: "New booking request",
    body,
    /** For a text, which has no title line. */
    text: `TiMag: new booking request from ${body}. Open TiMag to answer.`,
  };
};
