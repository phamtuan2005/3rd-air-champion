// Keeps the calendar on screen the same as the one on the server.
//
// Kunal, 2026-12-25: the phone buzzed "Kunal booked King, added to the
// calendar", and TiMag, open since before it, showed King empty. The calendar
// was read when TiMag opened and after the host's own changes, never for a
// change made anywhere else, and a phone keeps TiMag open for days.
//
// So TiMag asks for a short stamp that moves with every change
// (util/livePoll says when), and reads the days again only when it has moved.

/**
 * Returns the check to run on each poll. `readDays` puts the days on screen and
 * rejects when it could not; a stamp counts as seen only once they are there.
 */
export const calendarWatch = (readStamp: () => Promise<string>, readDays: () => Promise<void>) => {
  // The first stamp is that of the calendar TiMag has just read by itself.
  let seen: string | null = null;
  let busy = false;
  return async (): Promise<void> => {
    if (busy) return;
    busy = true;
    try {
      // The stamp before the days: a change between the two is read twice, not missed.
      const stamp = await readStamp();
      if (seen !== null && stamp !== seen) await readDays();
      seen = stamp;
    } catch {
      // No signal, or a server without the stamp yet. The next poll asks again.
    } finally {
      busy = false;
    }
  };
};
