// One writer of AirBnB stays per house at a time (2026-12-23, and on its own
// since 2026-12-24).
//
// A sync and an alert (util/airbnbAlerts) both look whether a night is free and
// then write it. Side by side, each could see it free and the stay would be
// there twice. A sync asked for while one runs is skipped, since the one running
// reads the same calendar; an alert waits its turn, because it has a booking to
// put in and nobody else will.
const running = new Set<string>();

/** Runs `fn` alone for the house, or returns null at once when something already is. */
export const ifFree = async <T>(house: string, fn: () => Promise<T>): Promise<T | null> => {
  if (running.has(house)) return null;
  running.add(house);
  try {
    return await fn();
  } finally {
    running.delete(house);
  }
};

const LOOK_AGAIN_MS = 100;
/**
 * Runs `fn` alone for the house, waiting for whatever is running. After
 * `patienceMs` it goes ahead anyway: a feed that hangs must not keep a booking
 * off the calendar, and the check after the sync puts right a stay that got in
 * twice (util/airbnbAlerts, settleEntered).
 */
export const whenFree = async <T>(house: string, fn: () => Promise<T>, patienceMs = 15_000): Promise<T> => {
  const until = Date.now() + patienceMs;
  while (running.has(house) && Date.now() < until) await new Promise((r) => setTimeout(r, LOOK_AGAIN_MS));
  if (running.has(house)) return fn();
  running.add(house);
  try {
    return await fn();
  } finally {
    running.delete(house);
  }
};
