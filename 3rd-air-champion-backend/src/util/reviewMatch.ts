// Whether two reviews of one room, in the SAME WORDS, are one review or two.
//
// The words used to settle it alone. Hakim's "Great" on Cozy was refused as
// already on file because an earlier guest had also written "Great" (host,
// 2027-01-01). Short reviews repeat; what tells them apart is who wrote them
// and which stay they are about.
//
// What is on file often lacks that: reviews split from a pasted page carry a
// month and no night, and the oldest may have no name at all. So a review is
// only taken for a NEW one on evidence — another stay, another guest, a date
// that cannot fit. Nothing known either way still means the same review, or
// pasting a page again would put a second copy of it on record.

export interface ReviewIdentity {
  guest?: string;
  guestName: string;
  /** The name it was first saved under, when the host has since corrected it. */
  postedName?: string;
  /** yyyy-MM-dd, the night the stay started, or "". */
  stayDate: string;
  /** yyyy-MM, or "". */
  reviewMonth: string;
  /** When it went on record. Absent on the review being added. */
  createdAt?: Date | string | null;
}

// Two guests both write "Great, very clean". Two guests do not write the same
// hundred characters: that is one review whose name was corrected, or was read
// wrong off the page ("Sacramento, California", 2026-10-08).
export const LONG_WORDS = 100;

/** "Wan-Lin (Christine) Chen" and "wan-lin" are the same first name; so are José and Jose. */
export const firstName = (s: string | undefined) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .split(/\s+/)[0]
    .replace(/[,.]+$/, "");

/** By first name, all AirBnB shows: "Mai" on the page is "Mai Nguyen" on the list. */
const sameGuest = (a: ReviewIdentity, b: ReviewIdentity): "yes" | "no" | "unknown" => {
  if (a.guest && b.guest && a.guest === b.guest) return "yes";
  const names = (r: ReviewIdentity) => [firstName(r.guestName), firstName(r.postedName)].filter(Boolean);
  const [x, y] = [names(a), names(b)];
  if (!x.length || !y.length) return "unknown";
  return x.some((n) => y.includes(n)) ? "yes" : "no";
};

const monthOf = (r: ReviewIdentity) => r.reviewMonth || r.stayDate.slice(0, 7);
const monthNumber = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7));
const dayOf = (d: Date | string) => new Date(d).toISOString().slice(0, 10);

/**
 * On record before the other could have been written, so not the same review.
 * AirBnB takes a review only after checkout: one saved by the day a stay began
 * is not about that stay. With a month only, a month's slack — "1 month ago"
 * is counted back to within a month.
 */
const onRecordBefore = (kept: ReviewIdentity, added: ReviewIdentity) => {
  if (!kept.createdAt) return false;
  const day = dayOf(kept.createdAt);
  if (added.stayDate) return day <= added.stayDate;
  return !!added.reviewMonth && monthNumber(added.reviewMonth) - monthNumber(day) > 1;
};

/** One review typed or pasted into the form, against one on file in the same words. */
export const sameReview = (kept: ReviewIdentity, added: ReviewIdentity, words: string): boolean => {
  // One room, one night: the stay settles it, whatever the names say.
  if (kept.stayDate && added.stayDate) return kept.stayDate === added.stayDate;
  if (onRecordBefore(kept, added)) return false;
  const [a, b] = [monthOf(kept), monthOf(added)];
  if (a && b && Math.abs(monthNumber(a) - monthNumber(b)) > 1) return false;
  return sameGuest(kept, added) !== "no" || words.length >= LONG_WORDS;
};

// The same question for a review read off a pasted page, where a wrong "new"
// adds a whole page of copies. The months are not compared: a page that says
// "1 year ago" puts a review up to a year from the month on record.
const samePageReview = (kept: ReviewIdentity, read: ReviewIdentity, words: string) =>
  !onRecordBefore(kept, read) && (sameGuest(kept, read) !== "no" || words.length >= LONG_WORDS);

/**
 * Which reviews on a page are already on file. All in the same words; each one
 * on file accounts for ONE on the page, so a review a guest posted twice is
 * kept twice (Wan-Lin on King) and the page pasted again adds nothing.
 *
 * The surest pairs go first. Taken in page order, a new guest at the top would
 * use up the record that belongs to the guest below.
 */
export const onFileFromPage = (page: ReviewIdentity[], kept: ReviewIdentity[], words: string): boolean[] => {
  const found = page.map(() => false);
  const used = kept.map(() => false);
  const sameMonth = (k: ReviewIdentity, r: ReviewIdentity) => !!monthOf(k) && monthOf(k) === monthOf(r);
  const passes: ((k: ReviewIdentity, r: ReviewIdentity) => boolean)[] = [
    (k, r) => sameGuest(k, r) === "yes" && sameMonth(k, r),
    (k, r) => sameGuest(k, r) === "yes",
    sameMonth,
    () => true,
  ];
  for (const sure of passes) {
    page.forEach((r, i) => {
      if (found[i]) return;
      const at = kept.findIndex((k, j) => !used[j] && sure(k, r) && samePageReview(k, r, words));
      if (at < 0) return;
      found[i] = true;
      used[at] = true;
    });
  }
  return found;
};
