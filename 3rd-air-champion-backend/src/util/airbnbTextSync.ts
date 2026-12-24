import { syncHostById } from "../jobs/autoSync";

// A text from AirBnB starts a sync (host, 2026-12-23).
//
// TiMag reads AirBnB's calendar links every 30 minutes, so a new booking could
// sit unseen for half an hour, long enough to sell the same night on TiBook.
// AirBnB texts the host's phone the moment a guest books, and the phone passes
// the text on (route/reminderPhoneRoute, /airbnb). Any AirBnB text will do: the
// sync reads AirBnB's own calendar, so it books only what AirBnB says is booked,
// whatever the text says.
//
// Since 2026-12-24 AirBnB's app alerts come the same way, because a text does
// not always arrive. After each sync the alerts themselves are checked and, for
// a new booking, entered (util/airbnbAlerts).
//
// Not once but three times: AirBnB's calendar link can lag its text by a few
// minutes, and a sync that runs before the booking reaches the link finds
// nothing. Texts that arrive close together share the same three runs, counted
// from the LAST of them: one that came nine minutes into another's ten used to
// get a single look, one minute after it arrived.
export const SYNC_AFTER_MS = [0, 3 * 60 * 1000, 10 * 60 * 1000];

// A guest typing five short messages is one look now, not five.
const MIN_GAP_MS = 60 * 1000;

interface Runs {
  timers: ReturnType<typeof setTimeout>[];
  /** When the last of these runs began, 0 before the first. */
  lastAt: number;
}
const pending = new Map<string, Runs>();

type Runner = (hostId: string) => Promise<unknown>;
let runner: Runner = syncHostById;
/** For tests. */
export const setTextSyncRunner = (fn: Runner | null) => {
  runner = fn ?? syncHostById;
  for (const { timers } of pending.values()) timers.forEach(clearTimeout);
  pending.clear();
};

/** Syncs the house now and twice more over ten minutes. False when runs were already on their way. */
export const syncSoon = (hostId: string): boolean => {
  const before = pending.get(hostId);
  before?.timers.forEach(clearTimeout);
  const lastAt = before?.lastAt ?? 0;
  const first = lastAt ? Math.max(0, lastAt + MIN_GAP_MS - Date.now()) : 0;
  const runs: Runs = { timers: [], lastAt };
  let left = SYNC_AFTER_MS.length;
  runs.timers = SYNC_AFTER_MS.map((ms) =>
    setTimeout(() => {
      runs.lastAt = Date.now();
      runner(hostId)
        .catch((error: any) => console.error("[AirBnB text] sync failed:", error?.message ?? error))
        .finally(() => {
          left -= 1;
          // Only its own: a later text may have replaced these by now.
          if (left === 0 && pending.get(hostId) === runs) pending.delete(hostId);
        });
    }, Math.max(ms, first)),
  );
  pending.set(hostId, runs);
  return !before;
};

// Kept for a few weeks so the wording AirBnB uses can be read, and the guest's
// name and confirmation code taken from it later. Never a sign-in code: those
// are for the host alone, and nothing here needs one.
export const isSignInCode = (text: string) =>
  /verification|security code|one[- ]time|passcode|\bOTP\b|log ?in code|sign[- ]in code/i.test(text);

export const isAirbnbText = (text: string) => /air\s?bnb/i.test(text);
