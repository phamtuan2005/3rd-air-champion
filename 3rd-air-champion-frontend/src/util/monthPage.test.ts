import { describe, expect, it } from "vitest";
import { isSameMonth } from "date-fns";
import { NUM_ROWS, buildMonthCells, hasRowsBelow, isPullBack } from "./monthPage";

// The guest calendar's page, in numbers: a nav, the rooms, a month that fills
// the screen between the nav and the bottom bar, and the bar. The same
// arithmetic as HeroShell (40svh of rooms) and the classic layout (a taller
// header, and a floor under the calendar on short windows).
interface Layout {
  name: string;
  screen: number;
  nav: number;
  rooms: number;
  bar: number;
  monthHeader: number; // month name and weekday letters
  line: number; // the holiday line
  floor?: number; // the least the month may be, px
}

const place = (l: Layout, scrollY: number) => {
  const month = Math.max(l.floor ?? 0, l.screen - l.nav - l.bar);
  const pageLeft = l.nav + l.rooms + month + l.bar - l.screen - scrollY;
  const monthTop = l.nav + l.rooms - scrollY;
  const gridTop = monthTop + l.monthHeader;
  const gridBottom = monthTop + month - l.line;
  // Sticky: pinned above the bar until its own place is higher than that.
  const lineTop = Math.min(gridBottom, l.screen - l.bar - l.line);
  return { gridTop, gridBottom, lineTop, pageLeft };
};

const hero = (name: string, screen: number, scale = 1): Layout => ({
  name, screen, nav: 48 * scale, rooms: screen * 0.4, bar: 73.6 * scale, monthHeader: 58 * scale, line: 32 * scale,
});

const LAYOUTS: Layout[] = [
  hero("Hero, laptop", 700),
  hero("Hero, short browser window", 500),
  hero("Hero, small phone", 568),
  hero("Hero, phone", 740),
  hero("Hero, phone with text at 150%", 740, 1.5),
  hero("Hero, phone with the browser bar at a fraction of a pixel", 663.4),
  { name: "Classic, phone", screen: 740, nav: 56, rooms: 640, bar: 0, monthHeader: 130, line: 24, floor: 416 },
  { name: "Classic, dates picked", screen: 664, nav: 56, rooms: 640, bar: 52, monthHeader: 130, line: 24, floor: 416 },
  { name: "Classic, short browser window", screen: 500, nav: 56, rooms: 420, bar: 52, monthHeader: 130, line: 24, floor: 416 },
];

// A guest swiping up over the calendar, 120px at a time, until the calendar
// takes a swipe for itself and changes month.
const swipeUntilMonthsMove = (l: Layout) => {
  let scrollY = 0;
  for (let i = 0; i < 50; i++) {
    const at = place(l, scrollY);
    if (!hasRowsBelow(at.gridBottom, at.lineTop, at.pageLeft)) return { ...at, swipes: i };
    scrollY += Math.min(120, at.pageLeft);
  }
  throw new Error("the calendar never let the months move");
};

const months = Array.from({ length: 48 }, (_, i) => new Date(2026, 11 + i, 1));
const key = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

describe("a month's page", () => {
  it("holds every date of every month, once", () => {
    for (const month of months) {
      const own = buildMonthCells(month).filter((c): c is Date => !!c && isSameMonth(c, month));
      const last = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
      expect(own.map((d) => d.getDate())).toEqual(Array.from({ length: last }, (_, i) => i + 1));
    }
  });

  it("never needs a seventh row", () => {
    for (const month of months) expect(buildMonthCells(month)).toHaveLength(NUM_ROWS * 7);
  });
});

describe("reaching the last week", () => {
  // March 29, 2027: a Monday in the fifth row. The guest saw two and a half
  // rows, and scrolling for the rest went to April.
  it("the months do not move while the last week is out of sight", () => {
    for (const l of LAYOUTS) {
      const at = place(l, 0);
      expect(at.gridBottom, l.name).toBeGreaterThan(at.lineTop);
      expect(hasRowsBelow(at.gridBottom, at.lineTop, at.pageLeft), l.name).toBe(true);
    }
  });

  it.each(LAYOUTS)("every date is on screen before the month changes: $name", (l) => {
    const at = swipeUntilMonthsMove(l);
    const rowH = (at.gridBottom - at.gridTop) / NUM_ROWS;
    for (const month of months) {
      buildMonthCells(month).forEach((date, cell) => {
        if (!date || !isSameMonth(date, month)) return;
        const bottom = at.gridTop + (Math.floor(cell / 7) + 1) * rowH;
        expect(bottom, key(date)).toBeLessThanOrEqual(at.lineTop + 4);
      });
    }
  });

  // The last week behind the pinned holiday line and the bottom bar is inside
  // the screen's edges and still cannot be seen or tapped.
  it("a last week behind the bottom bar still counts as out of sight", () => {
    const l = LAYOUTS[0];
    const nearly = place(l, l.rooms - 60);
    expect(nearly.gridBottom).toBeLessThan(l.screen);
    expect(hasRowsBelow(nearly.gridBottom, nearly.lineTop, nearly.pageLeft)).toBe(true);
  });

  it("a page with nothing left to scroll never holds the months back", () => {
    expect(hasRowsBelow(900, 600, 0)).toBe(false);
    expect(hasRowsBelow(900, 600, 0.6)).toBe(false);
  });

  it("rounding is not a hidden row", () => {
    expect(hasRowsBelow(600.7, 600, 300)).toBe(false);
  });
});

describe("pulling back a month", () => {
  it("is a clear pull down", () => {
    expect(isPullBack(4, 80)).toBe(true);
  });

  it("is not a tap that wobbled, a sideways swipe or a pull up", () => {
    expect(isPullBack(2, 12)).toBe(false);
    expect(isPullBack(90, 60)).toBe(false);
    expect(isPullBack(0, -80)).toBe(false);
  });
});
