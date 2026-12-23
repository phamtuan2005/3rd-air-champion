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
// Not once but three times: AirBnB's calendar link can lag its text by a few
// minutes, and a sync that runs before the booking reaches the link finds
// nothing. Texts that arrive close together share the same three runs.
export const SYNC_AFTER_MS = [0, 3 * 60 * 1000, 10 * 60 * 1000];

const pending = new Map<string, ReturnType<typeof setTimeout>[]>();

type Runner = (hostId: string) => Promise<unknown>;
let runner: Runner = syncHostById;
/** For tests. */
export const setTextSyncRunner = (fn: Runner | null) => {
  runner = fn ?? syncHostById;
  for (const timers of pending.values()) timers.forEach(clearTimeout);
  pending.clear();
};

/** Syncs the house now and twice more over ten minutes. False when runs are already on their way. */
export const syncSoon = (hostId: string): boolean => {
  if (pending.has(hostId)) return false;
  let left = SYNC_AFTER_MS.length;
  const timers = SYNC_AFTER_MS.map((ms) =>
    setTimeout(() => {
      runner(hostId)
        .catch((error: any) => console.error("[AirBnB text] sync failed:", error?.message ?? error))
        .finally(() => {
          left -= 1;
          if (left === 0) pending.delete(hostId);
        });
    }, ms),
  );
  pending.set(hostId, timers);
  return true;
};

// Kept for a few weeks so the wording AirBnB uses can be read, and the guest's
// name and confirmation code taken from it later. Never a sign-in code: those
// are for the host alone, and nothing here needs one.
export const isSignInCode = (text: string) =>
  /verification|security code|one[- ]time|passcode|\bOTP\b|log ?in code|sign[- ]in code/i.test(text);

export const isAirbnbText = (text: string) => /air\s?bnb/i.test(text);
