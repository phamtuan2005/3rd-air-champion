// Which bars of a month chart get their name written underneath.
//
// It used to be the first, the middle and the last bar. With four months on
// TiMag's visitors chart that left November bare, and the host asked why
// November was not shown when its bar was right there (2026-12-30). So every
// bar is named for as long as the names fit, and only then every second one,
// every third, and so on.

// What fits on the narrowest phone we design for, 360px: the bars get about
// 245px there, "May" is about 28px wide at TiMag's label size, and a year on
// the second line about 34px. Seven names leave each one 35px.
export const MOST_MONTH_NAMES = 7;

export interface MonthName {
  index: number; // which bar
  // Written on a second line, and only where it is news: under the first name
  // and under the first name of each later year. "Sep 2026" on one line under
  // every bar is twice as wide, so the first January would have thinned a
  // five-month chart straight back to bars without names.
  year: string | null;
}

// `months` are the bars' "yyyy-MM" strings, oldest first.
export const chartMonthNames = (months: string[]): MonthName[] => {
  const step = Math.max(1, Math.ceil(months.length / MOST_MONTH_NAMES));
  const last = months.length - 1;
  const oneYear = months.length === 0 || months[0].slice(0, 4) === months[last].slice(0, 4);

  const names: MonthName[] = [];
  let yearSaid = "";
  months.forEach((month, index) => {
    // Counted back from the last bar: that is this month, the one the host
    // looks at first, so it is never the one left out.
    if ((last - index) % step !== 0) return;
    const year = month.slice(0, 4);
    names.push({ index, year: oneYear || year === yearSaid ? null : year });
    yearSaid = year;
  });
  return names;
};
