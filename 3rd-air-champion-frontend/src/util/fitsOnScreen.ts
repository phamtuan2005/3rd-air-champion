// Whether a line of text fits its box without being cut off (FitsOr).
//
// Widths come from getBoundingClientRect, which is fractional, and a browser
// can lay a line out a fraction of a pixel wider than the box that holds it
// without anything being cut. Comparing them exactly flipped "Cozy or Cute"
// to the short form on some phones though every letter was showing, so a
// line counts as fitting up to one pixel over.
export const fitsWithin = (textWidth: number, boxWidth: number): boolean => {
  // Not laid out yet (a hidden tab, the first frame): say it fits, so the
  // guest sees the room names rather than a count that flicks to names.
  if (!(boxWidth > 0)) return true;
  return textWidth <= boxWidth + 1;
};
