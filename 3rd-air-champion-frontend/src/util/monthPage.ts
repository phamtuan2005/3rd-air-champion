// A month as TiBook's grid draws it, and who a swipe over it belongs to.
// Pure, so both can be tested without a browser.
import { addDays, getDay } from "date-fns";

// Six rows, always: a 31-day month that starts on a Friday or Saturday needs
// them, and every page being the same height is what makes paging by index work.
export const NUM_ROWS = 6;

// Every cell of one month's page, the days either side filled in.
export const buildMonthCells = (month: Date): (Date | null)[] => {
  const cells: (Date | null)[] = Array(NUM_ROWS * 7).fill(null);
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
  const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const startCol = getDay(firstDay);

  for (let i = 0; i < startCol; i++) {
    cells[i] = addDays(firstDay, i - startCol);
  }
  for (let i = 0; i < lastDay.getDate(); i++) {
    cells[startCol + i] = new Date(month.getFullYear(), month.getMonth(), i + 1);
  }
  const lastFilled = startCol + lastDay.getDate();
  for (let i = lastFilled; i < NUM_ROWS * 7; i++) {
    cells[i] = addDays(lastDay, i - lastFilled + 1);
  }
  return cells;
};

/*
 * Whether the month still has rows below the screen.
 *
 * Both layouts put the calendar under the rooms on a page that scrolls, so
 * until the page is scrolled its last weeks are out of sight. The calendar
 * kept every swipe and every turn of the wheel for itself and answered with
 * the NEXT month, so those weeks could not be brought up at all: a guest wrote
 * that March 29 "falls out of my screen limits", that zooming out did not help
 * (the layout is sized from the screen, so it zooms with it) and that scrolling
 * down snapped to April (2026-12-24).
 *
 * So while this is true a swipe over the calendar belongs to the page, which
 * brings the rest of the month up; once the whole month is on screen it
 * belongs to the months again.
 *
 * Read against the holiday line, not against the edge of the screen. The line
 * is pinned just above whatever sticks to the bottom (Hero's bar, the
 * selection bar) and lies OVER the last rows until the calendar is fully up,
 * then settles under them. Measured to the screen's edge instead, the last
 * week counted as visible while it was still behind the bar.
 */
// A hair of overlap is rounding (fractional dvh and rem), not a hidden date.
const ROUNDING_PX = 4;

export const hasRowsBelow = (
  gridBottom: number, // the grid's bottom edge, in viewport px
  lineTop: number, // the holiday line's top edge, in viewport px
  pageLeft: number, // how far the page can still scroll down, px
): boolean =>
  // Nothing left to scroll: never hold the months back for a page that has
  // no more to give, or the calendar would be stuck on one month.
  pageLeft > 1 && gridBottom - lineTop > ROUNDING_PX;

// A pull the other way, with the page already at its top, is "back a month".
// Only a clear one: a tap that wobbles must still pick its date.
const PULL_PX = 40;

export const isPullBack = (dx: number, dy: number): boolean =>
  dy >= PULL_PX && dy > Math.abs(dx) * 1.5;
