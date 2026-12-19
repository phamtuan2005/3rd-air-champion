// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/earlyCheckin.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

// The hour an early check-in guest arrives (host, 2026-12-19: "12pm or 1pm or
// 1:30pm we cannot put and let the system know"). Stored on the stay as
// `earlyCheckinAt`, "HH:mm" in 24-hour time, or "" when nobody has said.
//
// The hour is the cleaner's deadline: that room must be ready by then, so it
// is cleaned first, and of two early rooms the earlier arrival goes first.
// TiMag's lists and TiWork all read it through here (the backend gets a copy
// via scripts/sync-cleaning-rule.js).

// Half-hour steps from 8am to 3:30pm: an arrival from the usual check-in time
// on is not early, and before 8am the room is rarely free.
export const EARLY_CHECKIN_TIMES: string[] = (() => {
  const out: string[] = [];
  for (let m = 8 * 60; m < 16 * 60; m += 30) {
    out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  }
  return out;
})();

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Minutes after midnight, for ordering; null for "" or anything unreadable. */
export const earlyCheckinMinutes = (at: string | null | undefined): number | null => {
  const m = HHMM.exec(at ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** "13:30" → "1:30pm", "12:00" → "noon", "" → "". */
export const earlyCheckinLabel = (at: string | null | undefined): string => {
  const minutes = earlyCheckinMinutes(at);
  if (minutes == null) return "";
  const h = Math.floor(minutes / 60);
  const min = minutes % 60;
  if (h === 12 && min === 0) return "noon";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${min ? `:${String(min).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
};

/**
 * Of two early rooms, which the cleaner does first: the earlier arrival, and a
 * room whose hour nobody wrote down after every room with one — a known
 * deadline is the one that can be missed.
 */
export const compareEarlyCheckin = (a: string | null | undefined, b: string | null | undefined): number => {
  // 24 * 60, not Infinity: two unknown hours must compare equal, and
  // Infinity - Infinity is NaN, which leaves a sort in no defined order.
  const at = (x: string | null | undefined) => earlyCheckinMinutes(x) ?? 24 * 60;
  return at(a) - at(b);
};

/**
 * The words the cleaner texts carry (TiMag's To Do and Rooms to Clean), the
 * same shape as the late checkout's "start after 1pm": what to do, then by
 * when. "⏰ EARLY CHECK-IN, clean first, ready by 1:30pm".
 */
export const earlyCheckinText = (at: string | null | undefined): string => {
  const hour = earlyCheckinLabel(at);
  return `⏰ EARLY CHECK-IN, clean first${hour ? `, ready by ${hour}` : ""}`;
};
