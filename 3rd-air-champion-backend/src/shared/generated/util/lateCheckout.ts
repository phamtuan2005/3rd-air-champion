// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/lateCheckout.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

// What time a late-checkout guest actually leaves, read from what the host
// wrote on the stay.
//
// `lateCheckout` is only a yes/no. The hour lives in the host's own words —
// "late checkout 1pm" in the special request or the notes — and it decides
// when the cleaner can start that room and which late room goes first (host,
// 2026-12-05). TiMag's to-do list and TiWork both read it through this one
// function (the backend gets a copy via scripts/sync-cleaning-rule.js).
//
// Only a time NEXT TO a checkout word counts. Notes carry other times — "lands
// 1am", "arrives 3pm" — and reading one of those as the checkout hour would
// tell the cleaner to wait for the wrong thing.

export interface LateCheckoutTime {
  minutes: number; // minutes after midnight, for ordering
  label: string; // "1pm", "12:30pm", "noon"
}

const CHECKOUT_WORD = /check[\s-]?out|leav(?:e|es|ing)|depart(?:s|ing|ure)?/i;
// Words that make the time after them someone ARRIVING, not leaving:
// "late checkout, arriving 1am" is about the next guest.
const ARRIVAL_WORD = /arriv|\bland|check[\s-]?in|flight|\beta\b/i;
const TIME = /\b(noon)\b|\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?(?![\d:])/gi;

// The words a bare hour has to follow to be read as a time: "at 2",
// "until 1:30", "checkout 12". Without one, "late checkout, 2 guests" read as
// 2pm.
const LEADS_A_TIME = /(?:at|until|till|til|by|around|@|~|check[\s-]?out)\s*$/i;

const toTime = (m: RegExpExecArray, before: string): LateCheckoutTime | null => {
  if (m[1]) return { minutes: 12 * 60, label: "noon" };
  let h = Number(m[2]);
  const min = m[3] ? Number(m[3]) : 0;
  const ap = (m[4] ?? "").toLowerCase().replace(/\./g, "");
  if (min > 59) return null;
  if (ap) {
    // "1pm", "11:30 am" — said outright.
    if (h < 1 || h > 12) return null;
    if (ap === "pm" && h !== 12) h += 12;
    if (ap === "am" && h === 12) h = 0;
  } else if (!m[3] && !LEADS_A_TIME.test(before)) {
    return null;
  } else if (h >= 1 && h <= 7) {
    // "checkout at 2", "until 1:30" — a late checkout is later than the usual
    // morning one, so a small hour with no am/pm is the afternoon.
    h += 12;
  } else if (!(h >= 11 && h <= 19)) {
    // Anything else with no am/pm ("2 guests" aside, "room 9", "8") is not
    // read as a checkout time. 11–19 covers "11", "12", "14:00".
    return null;
  }
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const label =
    h === 12 && min === 0 ? "noon" : `${h12}${min ? `:${String(min).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
  return { minutes: h * 60 + min, label };
};

// The checkout time in one piece of text, or null. Looks at each sentence that
// mentions checking out: the first time after the checkout word, else the last
// one before it ("1pm checkout").
const fromText = (text: string): LateCheckoutTime | null => {
  for (const part of text.split(/[\n;]|\.\s/)) {
    const word = CHECKOUT_WORD.exec(part);
    if (!word) continue;
    let before: LateCheckoutTime | null = null;
    TIME.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = TIME.exec(part))) {
      const t = toTime(m, part.slice(0, m.index));
      if (!t) continue;
      if (m.index >= word.index) {
        if (ARRIVAL_WORD.test(part.slice(word.index + word[0].length, m.index))) continue;
        return t;
      }
      before = t;
    }
    if (before) return before;
  }
  return null;
};

// The special request first: it belongs to THIS stay. Notes are copied onto
// every stay the guest has in the room, so an old "late checkout 2pm" could
// be sitting there from a visit months ago.
export const lateCheckoutTime = (booking: {
  specialRequest?: string;
  notes?: string;
}): LateCheckoutTime | null =>
  fromText(booking.specialRequest ?? "") ?? fromText(booking.notes ?? "");
