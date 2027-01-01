import TTReviewEntry from "../model/ttReviewEntrySchema";
import TTReviewSource from "../model/ttReviewSourceSchema";
import { LatestReview, MAX_TOTAL_PASTE } from "./reviewDraft";
import { onFileFromPage, ReviewIdentity, sameReview } from "./reviewMatch";
import { hashOf, occurrenceKey } from "./reviewSplit";

// One guest's review, kept as its own record — the one place that does it, used
// by the form (one review typed in) and by the splitter (a whole page found in a
// paste), so both dedupe and describe a review the same way.

// Small enough that the request which carries it stays under the 8 KB CloudFront
// allows, even when every character weighs three bytes (see util/pasteUploads).
export const MAX_ENTRY_CHARS = 2000;

export interface EntryInput {
  roomId: string;
  guest?: string;
  guestName: string;
  /** yyyy-MM-dd, the night the stay started, when the host knows it. */
  stayDate: string;
  /** yyyy-MM, the month the review is dated, when only that is known. */
  reviewMonth: string;
  stars: number | null;
  text: string;
}

/**
 * Newest first, by the review's own date: the night the stay began where the
 * host entered it, else the first of the month the review is dated, else
 * nowhere (last). Then the latest added.
 *
 * Sorting by stayDate alone left every review from a split — which have only a
 * month — in the order they were added, the page's "most relevant" order: an
 * October 2025 review above a February 2026 one (host, 2026-10-07: "Sort in
 * descending time is what I like").
 */
export const reviewDateKey = (r: { stayDate?: string; reviewMonth?: string }) =>
  r.stayDate || (r.reviewMonth ? `${r.reviewMonth}-01` : "");

export const newestFirst = (a: any, b: any) =>
  reviewDateKey(b).localeCompare(reviewDateKey(a)) ||
  new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime();

/** The block a review is written into the room's file as: a heading of what is known, then the words. */
export const fileBlock = (e: Pick<EntryInput, "guestName" | "stayDate" | "reviewMonth" | "stars" | "text">) => {
  const head = [
    e.guestName && `Guest: ${e.guestName}`,
    e.stayDate && `Stay: ${e.stayDate}`,
    !e.stayDate && e.reviewMonth && `Month: ${e.reviewMonth}`,
    e.stars != null && `${e.stars} stars`,
  ]
    .filter(Boolean)
    .join(" · ");
  return head ? `— ${head} —\n${e.text}` : e.text;
};

/**
 * The room's file with one review's block taken out — only when that block is
 * there WHOLE, between blank lines (or at an end), so words that merely also
 * appear inside a pasted page are never cut out of it. Null when not found.
 */
export const withoutBlock = (file: string, block: string): string | null => {
  if (file === block) return "";
  if (file.startsWith(`${block}\n\n`)) return file.slice(block.length + 2);
  if (file.endsWith(`\n\n${block}`)) return file.slice(0, file.length - block.length - 2);
  const mid = file.indexOf(`\n\n${block}\n\n`);
  if (mid >= 0) return file.slice(0, mid) + file.slice(mid + block.length + 2);
  return null;
};

// A room's reviews on record, with what says whether two in the same words are
// one review. Read whole: a room has a couple of hundred, and the words on
// record can be looked up only by reading them (see inTheseWords).
const onRecord = (hostId: string, roomId: string): Promise<any[]> =>
  TTReviewEntry.find(
    { host: hostId, room: roomId },
    { hash: 1, text: 1, guest: 1, guestName: 1, postedName: 1, stayDate: 1, reviewMonth: 1, createdAt: 1 },
  ).lean() as any;

// Those in the same words — as first saved (the hash) or as they read now. An
// edit keeps the hash, so a review whose words the host corrected is found
// under both.
const inTheseWords = (rows: any[], text: string) => {
  const h = hashOf(text);
  return rows.filter((r) => String(r.hash).split("#")[0] === h || hashOf(String(r.text ?? "")) === h);
};

const identity = (r: any): ReviewIdentity => ({
  ...(r.guest ? { guest: String(r.guest) } : {}),
  guestName: r.guestName ?? "",
  postedName: r.postedName ?? "",
  stayDate: r.stayDate ?? "",
  reviewMonth: r.reviewMonth ?? "",
  createdAt: r.createdAt ?? null,
});

/** The first key for these words not in `taken`: the bare hash, else the next copy's. */
const freeKey = (taken: Set<string>, text: string) => {
  let n = 0;
  while (taken.has(occurrenceKey(text, n))) n++;
  return occurrenceKey(text, n);
};

// False when that key was taken in the meantime — the unique index on it is
// what stops two requests at once (a double tap) saving the review twice.
const create = async (hostId: string, e: EntryInput, hash: string, inFile: boolean): Promise<boolean> => {
  try {
    await TTReviewEntry.create({
      host: hostId,
      room: e.roomId,
      ...(e.guest ? { guest: e.guest } : {}),
      guestName: e.guestName,
      stayDate: e.stayDate,
      reviewMonth: e.reviewMonth,
      ...(e.stars != null ? { stars: e.stars } : {}),
      text: e.text,
      hash,
      inFile,
    });
    return true;
  } catch (error: any) {
    if (error?.code === 11000) return false;
    throw error;
  }
};

/** Whose review is already there, so the host can see which one it was taken for. */
export interface OnFile {
  guestName: string;
  stayDate: string;
  reviewMonth: string;
}

/**
 * Keeps ONE review, typed or pasted into the form, unless it is already on file
 * for that room: the same words AND nothing to say it is another guest's or
 * another stay's (util/reviewMatch has the rule).
 *
 * `appendToFile` also adds it to the end of the room's review file, which
 * drafting and Ask TiMag once read.
 */
export const saveEntry = async (
  hostId: string,
  e: EntryInput,
  opts: { appendToFile: boolean },
): Promise<{ added: boolean; onFile?: OnFile }> => {
  let added = false;
  // Again only when another request took the key first: what it saved is on
  // file now, and may be this very review.
  for (let tries = 0; !added; tries++) {
    const rows = await onRecord(hostId, e.roomId);
    const there = inTheseWords(rows, e.text).map(identity).find((k) => sameReview(k, e, e.text));
    if (there) {
      return { added: false, onFile: { guestName: there.guestName, stayDate: there.stayDate, reviewMonth: there.reviewMonth } };
    }
    added = await create(hostId, e, freeKey(new Set(rows.map((r) => r.hash)), e.text), opts.appendToFile);
    if (!added && tries >= 4) throw new Error("That review didn't save. Try again.");
  }

  if (opts.appendToFile) {
    const block = fileBlock(e);
    const file: any = await TTReviewSource.findOne({ host: hostId, room: e.roomId }, { text: 1 }).lean();
    const next = file?.text ? `${file.text}\n\n${block}` : block;
    if (next.length <= MAX_TOTAL_PASTE) {
      await TTReviewSource.updateOne(
        { host: hostId, room: e.roomId },
        { $set: { text: next, chars: next.length }, $setOnInsert: { name: "Guest reviews" } },
        { upsert: true },
      );
    }
  }
  return { added: true };
};

const pagePlan = (rows: any[], page: EntryInput[]): boolean[] => {
  const byWords = new Map<string, number[]>();
  page.forEach((e, i) => byWords.set(hashOf(e.text), [...(byWords.get(hashOf(e.text)) ?? []), i]));
  const onFile = page.map(() => false);
  for (const at of byWords.values()) {
    const text = page[at[0]].text;
    onFileFromPage(at.map((i) => page[i]), inTheseWords(rows, text).map(identity), text).forEach((v, j) => {
      onFile[at[j]] = v;
    });
  }
  return onFile;
};

/** Which reviews of a split page the room already has — the preview, and by the same rule what Add skips. */
export const pageOnFile = async (hostId: string, roomId: string, page: EntryInput[]): Promise<boolean[]> =>
  pagePlan(await onRecord(hostId, roomId), page);

/**
 * Keeps what a split page holds that is not on file yet. Looked at as a whole,
 * not one review at a time: each review on file accounts for one on the page.
 * Never written to the room's file — that is where these came from.
 *
 * The keys are all chosen before the first is saved, so Add pressed twice at
 * once chooses the same ones and the index lets only one of the two in.
 */
export const savePage = async (
  hostId: string,
  roomId: string,
  page: EntryInput[],
): Promise<{ added: number; skipped: number }> => {
  const rows = await onRecord(hostId, roomId);
  const onFile = pagePlan(rows, page);
  const taken = new Set<string>(rows.map((r) => r.hash));
  const keys = page.map((e, i) => {
    if (onFile[i]) return null;
    const key = freeKey(taken, e.text);
    taken.add(key);
    return key;
  });
  let added = 0;
  for (const [i, e] of page.entries()) {
    const key = keys[i];
    if (key && (await create(hostId, e, key, false))) added++;
  }
  return { added, skipped: page.length - added };
};

/**
 * Each room's reviews ON RECORD as one text — every review headed with its
 * guest, date and stars, newest first — for what reads reviews as prose
 * (drafting the summaries, Ask TiMag's search).
 *
 * The individual reviews are the house's one record of what guests said (host,
 * 2026-10-07: "We have now individual reviews"). Drafting and Ask TiMag used to
 * read the pasted pages instead, which drifted from the record — a review
 * deleted from the record stayed in its page — and kept every reviewer's words
 * twice.
 */
export const roomTextsFromEntries = async (hostId: string, roomIds?: string[]): Promise<Map<string, string>> => {
  const rows: any[] = (await TTReviewEntry.find({ host: hostId, ...(roomIds ? { room: { $in: roomIds } } : {}) }).lean()).sort(
    newestFirst,
  );
  const by = new Map<string, string[]>();
  for (const r of rows) {
    const k = String(r.room);
    by.set(k, [
      ...(by.get(k) ?? []),
      fileBlock({ guestName: r.guestName ?? "", stayDate: r.stayDate ?? "", reviewMonth: r.reviewMonth ?? "", stars: r.stars ?? null, text: String(r.text ?? "") }),
    ]);
  }
  return new Map([...by].map(([k, blocks]) => [k, blocks.join("\n\n")]));
};

/**
 * Each room's NEWEST review on record that carries a date — what TiBook's TT
 * calls "the latest review" once it is summarised and published. A room whose
 * reviews are all undated has none: newestFirst puts undated reviews last, so
 * one at the top would mean "latest" was only the latest typed in.
 */
export const latestFromEntries = async (hostId: string, roomIds?: string[]): Promise<Map<string, LatestReview>> => {
  const rows: any[] = (await TTReviewEntry.find({ host: hostId, ...(roomIds ? { room: { $in: roomIds } } : {}) }).lean()).sort(
    newestFirst,
  );
  const out = new Map<string, LatestReview>();
  for (const r of rows) {
    const k = String(r.room);
    if (out.has(k) || !reviewDateKey(r)) continue;
    // First name only, even when the host typed the full one: that is all
    // AirBnB itself publishes beside a review.
    const firstName = String(r.guestName ?? "").trim().split(/\s+/)[0];
    out.set(k, {
      text: String(r.text ?? ""),
      month: reviewDateKey(r).slice(0, 7),
      stars: r.stars ?? null,
      ...(firstName ? { firstName } : {}),
      ...(r.stayDate ? { stayDate: String(r.stayDate) } : {}),
    });
  }
  return out;
};
