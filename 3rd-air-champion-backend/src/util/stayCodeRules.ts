import { phoneKey } from "./usPhone";

// The rules util/stayCodes hands a guest's codes over by, apart from the
// database so they can be tested on their own. The reasons are there.

const DAY_MS = 24 * 60 * 60 * 1000;
const addNights = (key: string, n: number) =>
  new Date(Date.parse(`${key}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

export const CODES_DAYS_BEFORE = 3;

/** yyyy-MM-dd keys: does a stay of `nights` starting `start` show its codes, and its address, on `today`? */
export const stayShows = (start: string, nights: number, today: string) => {
  const checkout = addNights(start, Math.max(1, nights));
  const ended = today > checkout;
  return {
    address: !ended,
    codes: !ended && today >= addNights(start, -CODES_DAYS_BEFORE),
  };
};

/** The same person's number: equal digits, with a bare leading 1 on either side allowed. */
export const samePhone = (a: string, b: string) => {
  const x = phoneKey(a);
  const y = phoneKey(b);
  return x.length >= 10 && y.length >= 10 && (x === y || x === `1${y}` || y === `1${x}`);
};
